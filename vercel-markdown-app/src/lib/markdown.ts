export type HeadingItem = {
  id: string;
  level: number;
  text: string;
};

export type NestedHeadingItem = HeadingItem & {
  children: NestedHeadingItem[];
};

type RenderOptions = {
  resolveImageSrc?: (src: string) => string;
  resolveLinkHref?: (href: string) => string;
};

type RenderResult = {
  html: string;
  headings: HeadingItem[];
};

export type HeadingSection = {
  content: string;
  headingId: string;
  headingLevel: number;
  headingText: string;
};

function escapeHtml(input: string) {
  return input
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function escapeAttribute(input: string) {
  return escapeHtml(input).replaceAll("`", "&#96;");
}

function toPlainHeadingText(text: string) {
  return text
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1")
    .replace(/[\*_~]/g, "")
    .replace(/<[^>]*>/g, "")
    .trim();
}

function normalizeMathDelimiters(text: string) {
  return text
    .replace(/\\\\\(/g, "\\(")
    .replace(/\\\\\)/g, "\\)")
    .replace(/\\\\\[/g, "\\[")
    .replace(/\\\\\]/g, "\\]");
}

function toSlug(text: string, counts: Map<string, number>) {
  const base = text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-") || "section";

  const currentCount = counts.get(base) ?? 0;
  counts.set(base, currentCount + 1);

  if (currentCount === 0) {
    return base;
  }

  return `${base}-${currentCount}`;
}

function isExternalHref(href: string) {
  return /^[a-zA-Z][a-zA-Z\d+.-]*:/.test(href) || href.startsWith("//");
}

function renderInline(text: string, options: RenderOptions) {
  const tokenValues = new Map<string, string>();
  let tokenIndex = 0;

  const createToken = (html: string) => {
    const token = `@@INLINE_TOKEN_${tokenIndex}@@`;
    tokenValues.set(token, html);
    tokenIndex += 1;
    return token;
  };

  let processed = normalizeMathDelimiters(text);

  processed = processed.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (_match, alt, src) => {
    const resolvedSrc = options.resolveImageSrc
      ? options.resolveImageSrc(src.trim())
      : src.trim();

    return createToken(
      `<img src="${escapeAttribute(resolvedSrc)}" alt="${escapeAttribute(
        alt,
      )}" loading="lazy" decoding="async" />`,
    );
  });

  processed = processed.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_match, label, href) => {
    const resolvedHref = options.resolveLinkHref
      ? options.resolveLinkHref(href.trim())
      : href.trim();
    const externalAttrs = isExternalHref(resolvedHref)
      ? ' target="_blank" rel="noopener noreferrer"'
      : "";

    return createToken(
      `<a href="${escapeAttribute(resolvedHref)}"${externalAttrs}>${escapeHtml(
        label,
      )}</a>`,
    );
  });

  processed = processed.replace(/\$([^$\n]+)\$/g, (_match, expression) => {
    return createToken(
      `<span class="math-inline">\\(${escapeHtml(expression.trim())}\\)</span>`,
    );
  });

  processed = escapeHtml(processed)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\*([^*]+)\*/g, "<em>$1</em>");

  for (const [token, value] of tokenValues.entries()) {
    processed = processed.replaceAll(token, value);
  }

  return processed;
}

function stripMarkdownForSearch(text: string) {
  return text
    .replace(/```[\t ]*[a-zA-Z0-9_-]*\n([\s\S]*?)```/g, " $1 ")
    .replace(/~~~[\t ]*[a-zA-Z0-9_-]*\n([\s\S]*?)~~~/g, " $1 ")
    .replace(/\$\$([\s\S]*?)\$\$/g, " $1 ")
    .replace(/\$([^$\n]+)\$/g, " $1 ")
    .replace(/`([^`]+)`/g, " $1 ")
    .replace(/!\[[^\]]*\]\([^)]+\)/g, " ")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/[>#*_~`]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function renderMarkdownDocument(markdown: string, options: RenderOptions = {}): RenderResult {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const html: string[] = [];
  const headings: HeadingItem[] = [];

  const headingSlugCounts = new Map<string, number>();

  let inCodeBlock = false;
  let codeFenceMarker = "";
  let codeFenceLanguage = "";
  let inMathBlock = false;
  let inUnorderedList = false;
  let inOrderedList = false;
  let paragraphBuffer: string[] = [];
  let mathBuffer: string[] = [];

  const flushParagraph = () => {
    if (paragraphBuffer.length === 0) {
      return;
    }

    html.push(`<p>${renderInline(paragraphBuffer.join(" "), options)}</p>`);
    paragraphBuffer = [];
  };

  const flushMathBlock = () => {
    if (mathBuffer.length === 0) {
      return;
    }

    html.push(`<div class="math-block">\\[${escapeHtml(mathBuffer.join("\n").trim())}\\]</div>`);
    mathBuffer = [];
  };

  const closeLists = () => {
    if (inUnorderedList) {
      html.push("</ul>");
      inUnorderedList = false;
    }

    if (inOrderedList) {
      html.push("</ol>");
      inOrderedList = false;
    }
  };

  for (const rawLine of lines) {
    const line = rawLine;
    const trimmed = line.trim();

    const openingFenceMatch = trimmed.match(/^(```+|~~~+)\s*([a-zA-Z0-9_-]+)?\s*$/);
    if (!inCodeBlock && openingFenceMatch) {
      flushParagraph();
      closeLists();

      codeFenceMarker = openingFenceMatch[1];
      codeFenceLanguage = (openingFenceMatch[2] ?? "").toLowerCase();

      const languageAttribute = codeFenceLanguage
        ? ` class="language-${escapeAttribute(codeFenceLanguage)}"`
        : "";
      const preAttributes = codeFenceLanguage
        ? ` class="code-block" data-language="${escapeAttribute(codeFenceLanguage)}"`
        : ' class="code-block"';

      html.push(`<pre${preAttributes}><code${languageAttribute}>`);
      inCodeBlock = true;
      continue;
    }

    if (inCodeBlock) {
      const closingFenceMatch = trimmed.match(/^(```+|~~~+)\s*$/);
      const closesCurrentFence =
        closingFenceMatch &&
        closingFenceMatch[1][0] === codeFenceMarker[0] &&
        closingFenceMatch[1].length >= codeFenceMarker.length;

      if (closesCurrentFence) {
        html.push("</code></pre>");
        inCodeBlock = false;
        codeFenceMarker = "";
        codeFenceLanguage = "";
        continue;
      }

      html.push(`${escapeHtml(line)}\n`);
      continue;
    }

    const isMathFence = trimmed.startsWith("$$");
    if (isMathFence && !inMathBlock) {
      flushParagraph();
      closeLists();

      const oneLineExpression = trimmed.slice(2, -2).trim();
      if (trimmed.endsWith("$$") && trimmed.length > 4 && oneLineExpression.length > 0) {
        html.push(`<div class="math-block">\\[${escapeHtml(normalizeMathDelimiters(oneLineExpression))}\\]</div>`);
        continue;
      }

      inMathBlock = true;
      mathBuffer = [];
      continue;
    }

    if (isMathFence && inMathBlock) {
      flushMathBlock();
      inMathBlock = false;
      continue;
    }

    if (inMathBlock) {
      mathBuffer.push(normalizeMathDelimiters(line));
      continue;
    }

    if (!trimmed) {
      flushParagraph();
      closeLists();
      continue;
    }

    const headingMatch = trimmed.match(/^(#{1,6})\s+(.*)$/);
    if (headingMatch) {
      flushParagraph();
      closeLists();

      const level = headingMatch[1].length;
      const headingText = headingMatch[2].trim();
      const plainText = toPlainHeadingText(headingText);
      const id = toSlug(plainText, headingSlugCounts);

      headings.push({ id, level, text: plainText });
      html.push(`<h${level} id="${id}">${renderInline(headingText, options)}</h${level}>`);
      continue;
    }

    const unorderedListMatch = trimmed.match(/^[-*]\s+(.*)$/);
    if (unorderedListMatch) {
      flushParagraph();

      if (inOrderedList) {
        html.push("</ol>");
        inOrderedList = false;
      }

      if (!inUnorderedList) {
        html.push("<ul>");
        inUnorderedList = true;
      }

      html.push(`<li>${renderInline(unorderedListMatch[1], options)}</li>`);
      continue;
    }

    const orderedListMatch = trimmed.match(/^\d+\.\s+(.*)$/);
    if (orderedListMatch) {
      flushParagraph();

      if (inUnorderedList) {
        html.push("</ul>");
        inUnorderedList = false;
      }

      if (!inOrderedList) {
        html.push("<ol>");
        inOrderedList = true;
      }

      html.push(`<li>${renderInline(orderedListMatch[1], options)}</li>`);
      continue;
    }

    paragraphBuffer.push(trimmed);
  }

  flushParagraph();
  closeLists();
  flushMathBlock();

  if (inCodeBlock) {
    html.push("</code></pre>");
  }

  return {
    html: html.join("\n"),
    headings,
  };
}

export function extractHeadingSections(markdown: string): HeadingSection[] {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const sections: HeadingSection[] = [];
  const headingSlugCounts = new Map<string, number>();
  const prefaceLines: string[] = [];

  let currentSection: {
    contentLines: string[];
    headingId: string;
    headingLevel: number;
    headingText: string;
  } | null = null;

  const flushCurrentSection = () => {
    if (!currentSection) {
      return;
    }

    sections.push({
      content: stripMarkdownForSearch(currentSection.contentLines.join("\n")),
      headingId: currentSection.headingId,
      headingLevel: currentSection.headingLevel,
      headingText: currentSection.headingText,
    });

    currentSection = null;
  };

  for (const line of lines) {
    const trimmed = line.trim();
    const headingMatch = trimmed.match(/^(#{1,6})\s+(.*)$/);

    if (headingMatch) {
      flushCurrentSection();

      const level = headingMatch[1].length;
      const headingText = toPlainHeadingText(headingMatch[2].trim());
      const headingId = toSlug(headingText, headingSlugCounts);

      currentSection = {
        contentLines: prefaceLines.splice(0),
        headingId,
        headingLevel: level,
        headingText,
      };
      continue;
    }

    if (currentSection) {
      currentSection.contentLines.push(line);
    } else {
      prefaceLines.push(line);
    }
  }

  flushCurrentSection();

  if (sections.length > 0) {
    return sections;
  }

  const fallbackContent = stripMarkdownForSearch(markdown);
  if (!fallbackContent) {
    return [];
  }

  return [
    {
      content: fallbackContent,
      headingId: "document",
      headingLevel: 1,
      headingText: "Document",
    },
  ];
}

export function toNestedHeadings(headings: HeadingItem[]): NestedHeadingItem[] {
  const root: NestedHeadingItem[] = [];
  const stack: NestedHeadingItem[] = [];

  for (const heading of headings) {
    const nextNode: NestedHeadingItem = {
      ...heading,
      children: [],
    };

    while (stack.length > 0 && stack[stack.length - 1].level >= heading.level) {
      stack.pop();
    }

    if (stack.length === 0) {
      root.push(nextNode);
    } else {
      stack[stack.length - 1].children.push(nextNode);
    }

    stack.push(nextNode);
  }

  return root;
}
