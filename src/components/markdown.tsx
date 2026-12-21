import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

/**
 * User-authored markdown (resolution write-ups). react-markdown never renders raw HTML,
 * so this is XSS-safe; links open in a new tab without an opener. Code blocks and tables scroll
 * inside their own box instead of widening the page.
 */
export function Markdown({ children }: { children: string }) {
  return (
    <div className="min-w-0 space-y-2 text-small leading-relaxed text-ink [&_a]:text-ink [&_a]:underline [&_a]:underline-offset-4 [&_blockquote]:border-l-2 [&_blockquote]:border-line [&_blockquote]:pl-3 [&_blockquote]:text-muted [&_code]:rounded-chip [&_code]:bg-surface-2 [&_code]:px-1 [&_pre]:overflow-x-auto [&_pre]:rounded-chip [&_pre]:bg-surface-2 [&_pre]:p-3 [&_pre]:text-caption [&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_h1]:heading [&_h1]:text-title [&_h2]:font-semibold [&_h3]:font-semibold [&_li]:ml-5 [&_ol]:list-decimal [&_table]:w-full [&_td]:border [&_td]:border-line [&_td]:px-2 [&_th]:border [&_th]:border-line [&_th]:px-2 [&_ul]:list-disc">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ href, children: c }) => (
            <a href={href} target="_blank" rel="noopener noreferrer nofollow">
              {c}
            </a>
          ),
          table: ({ children: c }) => (
            <div className="overflow-x-auto">
              <table>{c}</table>
            </div>
          ),
          img: ({ src, alt }) => (
            <a href={typeof src === "string" ? src : undefined} target="_blank" rel="noopener noreferrer nofollow">
              {alt || "image"}
            </a>
          ),
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
