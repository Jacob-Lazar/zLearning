"use client";

import { useEffect, useRef } from "react";

type MathJaxApi = {
  typesetPromise?: (elements?: HTMLElement[]) => Promise<void>;
  startup?: {
    promise?: Promise<void>;
  };
};

type MarkdownContentProps = {
  className?: string;
  html: string;
};

export default function MarkdownContent({ className, html }: MarkdownContentProps) {
  const containerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const tryTypeset = async () => {
      const mathJax = (window as Window & { MathJax?: MathJaxApi }).MathJax;
      const container = containerRef.current;

      if (!mathJax?.typesetPromise || !container) {
        return false;
      }

      try {
        await (mathJax.startup?.promise ?? Promise.resolve());
        await mathJax.typesetPromise([container]);
        return true;
      } catch {
        // Swallow runtime typesetting failures and keep raw LaTeX visible.
        return false;
      }
    };

    void tryTypeset();

    let attempts = 0;
    const interval = window.setInterval(() => {
      attempts += 1;
      void tryTypeset().then((done) => {
        if (done || attempts >= 12) {
          window.clearInterval(interval);
        }
      });
    }, 250);

    return () => {
      window.clearInterval(interval);
    };
  }, [html]);

  return (
    <article
      ref={containerRef}
      className={className}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
