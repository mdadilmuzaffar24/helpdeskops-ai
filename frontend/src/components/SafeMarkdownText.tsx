import { Fragment } from "react";

interface SafeMarkdownTextProps {
  text: string;
}

function renderInline(line: string) {
  const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-900 dark:text-slate-100">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={idx}
          className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[0.85em] text-indigo-700 dark:bg-slate-800 dark:text-indigo-300"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <Fragment key={idx}>{part}</Fragment>;
  });
}

/**
 * Safe plain-React renderer supporting paragraphs, bullets, bold, and inline code.
 * Never uses dangerouslySetInnerHTML or injects raw HTML from model responses.
 */
export function SafeMarkdownText({ text }: SafeMarkdownTextProps) {
  const lines = text.split("\n");
  const blocks: Array<{ type: "p" | "ul"; lines: string[] }> = [];

  for (const raw of lines) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    if (/^[-•*]\s+/.test(trimmed)) {
      const content = trimmed.replace(/^[-•*]\s+/, "");
      const last = blocks[blocks.length - 1];
      if (last && last.type === "ul") {
        last.lines.push(content);
      } else {
        blocks.push({ type: "ul", lines: [content] });
      }
    } else {
      const last = blocks[blocks.length - 1];
      if (last && last.type === "p") {
        last.lines.push(trimmed);
      } else {
        blocks.push({ type: "p", lines: [trimmed] });
      }
    }
  }

  return (
    <div className="space-y-2 text-sm leading-6 text-slate-700 dark:text-slate-200">
      {blocks.map((block, bIdx) =>
        block.type === "ul" ? (
          <ul key={bIdx} className="list-disc space-y-1 pl-5">
            {block.lines.map((line, lIdx) => (
              <li key={lIdx}>{renderInline(line)}</li>
            ))}
          </ul>
        ) : (
          <p key={bIdx}>{block.lines.map((line, lIdx) => (
            <Fragment key={lIdx}>
              {lIdx > 0 && " "}
              {renderInline(line)}
            </Fragment>
          ))}</p>
        ),
      )}
    </div>
  );
}
