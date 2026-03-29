"use client";

import { useMemo, useState } from "react";
import { extractHeadingSections, type HeadingSection } from "@/lib/markdown";

type DocumentSearchProps = {
  markdownSource: string;
};

type IndexedSection = {
  children: number[];
  descendantsSearchableText: string;
  fullSearchableText: string;
  ownSearchableText: string;
  path: string;
  section: HeadingSection;
};

function buildSnippet(content: string, query: string) {
  const normalized = content.replace(/\s+/g, " ").trim();

  if (!normalized) {
    return "No section body text available.";
  }

  const matchIndex = normalized.toLowerCase().indexOf(query.toLowerCase());

  if (matchIndex < 0) {
    const fallback = normalized.slice(0, 150);
    return normalized.length > 150 ? `${fallback}...` : fallback;
  }

  const start = Math.max(0, matchIndex - 55);
  const end = Math.min(normalized.length, matchIndex + query.length + 90);

  const prefix = start > 0 ? "..." : "";
  const suffix = end < normalized.length ? "..." : "";

  return `${prefix}${normalized.slice(start, end)}${suffix}`;
}

function queryMatchesAllTokens(target: string, tokens: string[]) {
  return tokens.every((token) => target.includes(token));
}

function buildIndexedSections(markdownSource: string) {
  const sections = extractHeadingSections(markdownSource);
  const indexedSections: IndexedSection[] = [];
  const stack: number[] = [];

  for (const section of sections) {
    while (
      stack.length > 0 &&
      indexedSections[stack[stack.length - 1]].section.headingLevel >= section.headingLevel
    ) {
      stack.pop();
    }

    const parentIndex = stack.length > 0 ? stack[stack.length - 1] : null;
    const path =
      parentIndex === null
        ? section.headingText
        : `${indexedSections[parentIndex].path} > ${section.headingText}`;

    indexedSections.push({
      children: [],
      descendantsSearchableText: "",
      fullSearchableText: "",
      ownSearchableText: `${section.headingText} ${section.content}`.toLowerCase(),
      path,
      section,
    });

    const currentIndex = indexedSections.length - 1;
    if (parentIndex !== null) {
      indexedSections[parentIndex].children.push(currentIndex);
    }

    stack.push(currentIndex);
  }

  for (let index = indexedSections.length - 1; index >= 0; index -= 1) {
    const descendantText = indexedSections[index].children
      .map((childIndex) => indexedSections[childIndex].fullSearchableText)
      .join(" ")
      .trim();

    indexedSections[index].descendantsSearchableText = descendantText;
    indexedSections[index].fullSearchableText = `${indexedSections[index].ownSearchableText} ${descendantText}`
      .trim();
  }

  return indexedSections;
}

export default function DocumentSearch({ markdownSource }: DocumentSearchProps) {
  const [query, setQuery] = useState("");
  const normalizedQuery = query.trim().toLowerCase();
  const indexedSections = useMemo(() => buildIndexedSections(markdownSource), [markdownSource]);

  const matches = useMemo(() => {
    if (!normalizedQuery) {
      return [];
    }

    const queryTokens = normalizedQuery.split(/\s+/).filter(Boolean);

    return indexedSections
      .map((indexedSection) => {
        const isOwnMatch = queryMatchesAllTokens(indexedSection.ownSearchableText, queryTokens);
        const isNestedMatch =
          !isOwnMatch && queryMatchesAllTokens(indexedSection.fullSearchableText, queryTokens);

        if (!isOwnMatch && !isNestedMatch) {
          return null;
        }

        const headingTextLower = indexedSection.section.headingText.toLowerCase();
        const isHeadingMatch = queryMatchesAllTokens(headingTextLower, queryTokens);
        const score = isHeadingMatch ? 4 : isOwnMatch ? 3 : 2;

        return {
          headingId: indexedSection.section.headingId,
          headingText: indexedSection.section.headingText,
          path: indexedSection.path,
          score,
          snippet: isOwnMatch
            ? buildSnippet(indexedSection.section.content, normalizedQuery)
            : "Match found in nested subsection content.",
        };
      })
      .filter(
        (
          result,
        ): result is {
          headingId: string;
          headingText: string;
          path: string;
          score: number;
          snippet: string;
        } => {
        return result !== null;
      },
      )
      .sort((left, right) => right.score - left.score)
      .slice(0, 25);
  }, [indexedSections, normalizedQuery]);

  return (
    <div className="doc-search">
      <label htmlFor="doc-search-input">Search this page</label>
      <input
        id="doc-search-input"
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Type keywords..."
      />

      {!normalizedQuery ? (
        <p className="doc-search-hint">Search headings, nested sections, and body text.</p>
      ) : null}

      {normalizedQuery && matches.length === 0 ? (
        <p className="doc-search-empty">No matching sections.</p>
      ) : null}

      {matches.length > 0 ? (
        <ul className="doc-search-results">
          {matches.map((match) => (
            <li key={match.headingId}>
              <a href={`#${match.headingId}`}>{match.headingText}</a>
              {match.path !== match.headingText ? <small>{match.path}</small> : null}
              <p>{match.snippet}</p>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
