import React from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { cn } from "../../utils/cn";

export interface MarkdownContentProps {
  content?: string | null;
  children?: string;
  size?: "sm" | "md";
  className?: string;
}

export const MarkdownContent: React.FC<MarkdownContentProps> = ({
  content,
  children,
  size = "md",
  className,
}) => {
  const isSmall = size === "sm";
  const markdownSource = content ?? children ?? "";

  return (
    <div
      className={cn(
        "text-ink leading-relaxed break-words",
        isSmall ? "text-xs sm:text-sm space-y-2.5" : "text-sm sm:text-[15px] space-y-3.5",
        className
      )}
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          h1: ({ children: nodeChildren }) => (
            <h1
              className={cn(
                "font-serif font-semibold text-ink tracking-tight mt-5 first:mt-0",
                isSmall ? "text-lg" : "text-2xl"
              )}
            >
              {nodeChildren}
            </h1>
          ),
          h2: ({ children: nodeChildren }) => (
            <h2
              className={cn(
                "font-serif font-semibold text-ink tracking-tight mt-4 first:mt-0",
                isSmall ? "text-base" : "text-xl"
              )}
            >
              {nodeChildren}
            </h2>
          ),
          h3: ({ children: nodeChildren }) => (
            <h3
              className={cn(
                "font-serif font-semibold text-ink mt-3.5 first:mt-0",
                isSmall ? "text-sm" : "text-lg"
              )}
            >
              {nodeChildren}
            </h3>
          ),
          p: ({ children: nodeChildren }) => (
            <p className="text-ink leading-relaxed">{nodeChildren}</p>
          ),
          strong: ({ children: nodeChildren }) => (
            <strong className="font-semibold text-ink">{nodeChildren}</strong>
          ),
          em: ({ children: nodeChildren }) => (
            <em className="italic text-ink-secondary">{nodeChildren}</em>
          ),
          ul: ({ children: nodeChildren }) => (
            <ul className="list-disc pl-5 space-y-1.5 text-ink">{nodeChildren}</ul>
          ),
          ol: ({ children: nodeChildren }) => (
            <ol className="list-decimal pl-5 space-y-1.5 text-ink">{nodeChildren}</ol>
          ),
          li: ({ children: nodeChildren }) => (
            <li className="leading-relaxed">{nodeChildren}</li>
          ),
          blockquote: ({ children: nodeChildren }) => (
            <blockquote className="border-l-2 border-terracotta bg-terracotta-subtle/40 pl-4 pr-3 py-2 rounded-r-lg italic text-ink-secondary">
              {nodeChildren}
            </blockquote>
          ),
          a: ({ href, children: nodeChildren }) => (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="text-terracotta-cta underline underline-offset-4 hover:text-terracotta-hover font-medium"
            >
              {nodeChildren}
            </a>
          ),
          img: ({ src, alt }) => (
            <img
              src={src}
              alt={alt || "Ảnh minh họa"}
              loading="lazy"
              className="rounded-xl border border-border max-w-full h-auto my-3"
            />
          ),
          hr: () => <hr className="border-border my-4" />,
          table: ({ children: nodeChildren }) => (
            <div className="overflow-x-auto rounded-xl border border-border my-3">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                {nodeChildren}
              </table>
            </div>
          ),
          thead: ({ children: nodeChildren }) => (
            <thead className="bg-surface border-b border-border text-ink-secondary font-medium">
              {nodeChildren}
            </thead>
          ),
          th: ({ children: nodeChildren }) => (
            <th className="px-3.5 py-2.5 font-semibold text-ink">{nodeChildren}</th>
          ),
          td: ({ children: nodeChildren }) => (
            <td className="px-3.5 py-2.5 border-t border-border text-ink-secondary">
              {nodeChildren}
            </td>
          ),
          pre: ({ children: nodeChildren }) => (
            <pre className="bg-surface border border-border rounded-xl p-3.5 overflow-x-auto text-xs font-mono text-ink my-2.5">
              {nodeChildren}
            </pre>
          ),
          code: ({ className: codeClassName, children: nodeChildren }) => {
            const isBlock = Boolean(codeClassName);
            if (isBlock) {
              return (
                <code className={cn("font-mono text-xs", codeClassName)}>
                  {nodeChildren}
                </code>
              );
            }
            return (
              <code className="bg-pill border border-border px-1.5 py-0.5 rounded text-[0.85em] font-mono text-ink">
                {nodeChildren}
              </code>
            );
          },
        }}
      >
        {markdownSource}
      </ReactMarkdown>
    </div>
  );
};
