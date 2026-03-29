import type { Metadata } from "next";
import path from "node:path";
import Link from "next/link";
import { notFound } from "next/navigation";
import DocumentSearch from "@/components/document-search";
import MarkdownContent from "@/components/markdown-content";
import { readMarkdownFileFromSegments } from "@/lib/compendium";
import {
  renderMarkdownDocument,
  toNestedHeadings,
  type NestedHeadingItem,
} from "@/lib/markdown";

type PageProps = {
  params: Promise<{
    slug: string[];
  }>;
};

function isExternalHref(href: string) {
  return /^[a-zA-Z][a-zA-Z\d+.-]*:/.test(href) || href.startsWith("//");
}

function resolveCompendiumRelativePath(target: string, fromMarkdownPath: string) {
  if (target.startsWith("#") || isExternalHref(target)) {
    return null;
  }

  const normalized = target.startsWith("/")
    ? path.posix.normalize(target.slice(1))
    : path.posix.normalize(path.posix.join(path.posix.dirname(fromMarkdownPath), target));

  if (normalized === ".." || normalized.startsWith("../")) {
    return null;
  }

  return normalized;
}

function toAssetRoute(relativePath: string) {
  const encodedPath = relativePath.split("/").map((segment) => encodeURIComponent(segment));
  return `/compendium-assets/${encodedPath.join("/")}`;
}

function toDocRoute(relativeMarkdownPath: string) {
  const encodedPath = relativeMarkdownPath
    .split("/")
    .map((segment) => encodeURIComponent(segment));

  return `/doc/${encodedPath.join("/")}`;
}

function NestedToc({ items }: { items: NestedHeadingItem[] }) {
  return (
    <ul className="toc-list">
      {items.map((item) => (
        <li key={item.id}>
          <a href={`#${item.id}`}>{item.text}</a>
          {item.children.length > 0 ? <NestedToc items={item.children} /> : null}
        </li>
      ))}
    </ul>
  );
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const file = await readMarkdownFileFromSegments(slug);

  if (!file) {
    return {
      title: "Document Not Found",
    };
  }

  return {
    title: file.relativePath,
  };
}

export default async function DocumentPage({ params }: PageProps) {
  const { slug } = await params;
  const file = await readMarkdownFileFromSegments(slug);

  if (!file) {
    notFound();
  }

  const { html, headings } = renderMarkdownDocument(file.source, {
    resolveImageSrc: (src) => {
      const resolved = resolveCompendiumRelativePath(src, file.relativePath);

      if (!resolved) {
        return src;
      }

      return toAssetRoute(resolved);
    },
    resolveLinkHref: (href) => {
      if (href.startsWith("#") || isExternalHref(href)) {
        return href;
      }

      const resolved = resolveCompendiumRelativePath(href, file.relativePath);

      if (!resolved) {
        return href;
      }

      if (resolved.toLowerCase().endsWith(".md")) {
        return toDocRoute(resolved);
      }

      return toAssetRoute(resolved);
    },
  });

  const nestedHeadings = toNestedHeadings(headings);

  return (
    <main className="mx-auto w-full max-w-4xl px-6 py-10">
      <Link href="/" className="text-sm text-blue-700 hover:underline">
        Back to all documents
      </Link>
      <h1 className="mt-4 text-2xl font-bold">{file.relativePath}</h1>

      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_260px]">
        <MarkdownContent className="markdown-body" html={html} />

        {file.source ? (
          <aside className="toc-panel">
            <DocumentSearch markdownSource={file.source} />
            {nestedHeadings.length > 0 ? (
              <>
                <h2>Contents</h2>
                <NestedToc items={nestedHeadings} />
              </>
            ) : null}
          </aside>
        ) : null}
      </div>
    </main>
  );
}
