import React from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { cn } from "../../utils/cn";

export interface MarkdownContentProps {
  content: string;
  size?: "sm" | "md";
  className?: string;
}

export const MarkdownContent: React.FC<MarkdownContentProps> = ({
  content,
  size = "md",
  className,
}) => {
  const isSmall = size === "sm";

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
          h1: ({ children }) => (
            <h1
              className={cn(
                "font-serif font-semibold text-ink tracking-tight mt-5 first:mt-0",
                isSmall ? "text-lg" : "text-2xl"
              )}
            >
              {children}
            </h1>
          ),
          h2: ({ children }) => (
            <h2
              className={cn(
                "font-serif font-semibold text-ink tracking-tight mt-4 first:mt-0",
                isSmall ? "text-base" : "text-xl"
              )}
            >
              {children}
            </h2>
          ),
          h3: ({ children }) => (
            <h3
              className={cn(
                "font-serif font-semibold text-ink mt-3.5 first:mt-0",
                isSmall ? "text-sm" : "text-lg"
              )}
            >
              {children}
            </h3>
          ),
          p: ({ children }) => (
            <p className="text-ink leading-relaxed">{children}</p>
          ),
          strong: ({ children }) => (
            <strong className="font-semibold text-ink">{children}</strong>
          ),
          em: ({ children }) => (
            <em className="italic text-ink-secondary">{children}</em>
          ),
          ul: ({ children }) => (
            <ul className="list-disc pl-5 space-y-1.5 text-ink">{children}</ul>
          ),
          ol: ({ children }) => (
            <ol className="list-decimal pl-5 space-y-1.5 text-ink">{children}</ol>
          ),
          li: ({ children }) => <li className="leading-relaxed">{children}</li>,
          blockquote: ({ children }) => (
            <blockquote className="border-l-2 border-terracotta bg-terracotta-subtle/40 pl-4 pr-3 py-2 rounded-r-lg italic text-ink-secondary">
              {children}
            </blockquote>
          ),
          a: ({ href, children }) => (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="text-terracotta-cta underline underline-offset-4 hover:text-terracotta-hover font-medium"
            >
              {children}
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
          table: ({ children }) => (
            <div className="overflow-x-auto rounded-xl border border-border my-3">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                {children}
              </table>
            </div>
          ),
          thead: ({ children }) => (
            <thead className="bg-surface border-b border-border text-ink-secondary font-medium">
              {children}
            </thead>
          ),
          th: ({ children }) => (
            <th className="px-3.5 py-2.5 font-semibold text-ink">{children}</th>
          ),
          td: ({ children }) => (
            <td className="px-3.5 py-2.5 border-t border-border text-ink-secondary">
              {children}
            </td>
          ),
          pre: ({ children }) => (
            <pre className="bg-surface border border-border rounded-xl p-3.5 overflow-x-auto text-xs font-mono text-ink my-2.5">
              {children}
            </pre>
          ),
          code: ({ className: codeClassName, children }) => {
            const isBlock = Boolean(codeClassName);
            if (isBlock) {
              return <code className={cn("font-mono text-xs", codeClassName)}>{children}</code>;
            }
            return (
              <code className="bg-pill border border-border px-1.5 py-0.5 rounded text-[0.85em] font-mono text-ink">
                {children}
              </code>
            );
          },
        }}
      >
        {content || ""}
      </ReactMarkdown>
    </div>
  );
};
