import { Fragment } from "react";

interface SafeMarkdownTextProps {
  text: string;
}

/**
 * Renders inline bold (**text**), inline code (`code`), and bracketed source refs ([S1]).
 * Never uses dangerouslySetInnerHTML or injects raw HTML from untrusted output.
 */
function renderInline(line: string) {
  const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`|\[S\d+\])/g);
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
    if (/^\[S\d+\]$/.test(part)) {
      return (
        <span
          key={idx}
          className="mx-0.5 inline-flex items-center rounded border border-indigo-200 bg-indigo-50 px-1 py-0 font-mono text-[0.75em] font-semibold text-indigo-700 align-baseline dark:border-indigo-800/80 dark:bg-indigo-950/60 dark:text-indigo-300"
        >
          {part}
        </span>
      );
    }
    return <Fragment key={idx}>{part}</Fragment>;
  });
}

function isTableSeparatorLine(line: string): boolean {
  const trimmed = line.trim();
  return /^\|?(?:\s*:?-{3,}:?\s*\|)+\s*:?-{3,}:?\s*\|?$/.test(trimmed);
}

function parseTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  return trimmed.split("|").map((cell) => cell.trim());
}

/**
 * When the backend extractive fallback collapses whitespace (`re.sub(r"\s+", " ", ...)`),
 * Markdown tables arrive flattened onto one line with `| --- |` separators.
 * We NEVER guess missing rows/columns: we only insert clean visual line breaks around
 * separator tokens and double-pipe row boundaries so original text stays verbatim & readable.
 */
function formatFlattenedPipes(line: string): string[] | null {
  const pipeCount = (line.match(/\|/g) ?? []).length;
  if (pipeCount < 4) return null;

  // Split safely on double-pipe row boundaries or markdown divider patterns without dropping values.
  const segments = line
    .replace(/\|\s*(?::?-{3,}:?\s*\|)+/g, "\n")
    .replace(/\|\s+\|/g, "\n")
    .split("\n")
    .map((s) => s.replace(/^\s*\|\s*|\s*\|\s*$/g, "").trim())
    .filter(Boolean);

  if (segments.length <= 1) return null;
  return segments;
}

type Block =
  | { type: "p"; lines: string[] }
  | { type: "ul"; lines: string[] }
  | { type: "table"; headers: string[]; rows: string[][] };

/**
 * Safe plain-React renderer supporting paragraphs, bullet lists, well-formed
 * Markdown tables, readable fallback for flattened pipe-delimited extractive text,
 * bold, inline code, and source reference badges ([S1], [S2]).
 * Never uses dangerouslySetInnerHTML or injects raw HTML from model responses.
 */
export function SafeMarkdownText({ text }: SafeMarkdownTextProps) {
  const rawLines = text.split("\n");
  const blocks: Block[] = [];

  for (let i = 0; i < rawLines.length; i++) {
    const trimmed = rawLines[i].trim();
    if (!trimmed) continue;

    // Detect well-formed multi-line Markdown table (header + separator row + 0+ body rows)
    const nextLine = rawLines[i + 1]?.trim() ?? "";
    if (trimmed.includes("|") && isTableSeparatorLine(nextLine)) {
      const headers = parseTableRow(trimmed);
      const rows: string[][] = [];
      i += 2; // advance past header and separator
      while (i < rawLines.length) {
        const rowLine = rawLines[i].trim();
        if (!rowLine || !rowLine.includes("|")) {
          i -= 1;
          break;
        }
        const cells = parseTableRow(rowLine);
        if (cells.length === headers.length) {
          rows.push(cells);
        } else {
          // Malformed row width: stop table parsing rather than guessing columns.
          i -= 1;
          break;
        }
        i += 1;
      }
      if (headers.length > 0 && rows.length > 0) {
        blocks.push({ type: "table", headers, rows });
        continue;
      }
    }

    if (/^[-•*]\s+/.test(trimmed)) {
      const content = trimmed.replace(/^[-•*]\s+/, "");
      const last = blocks[blocks.length - 1];
      if (last && last.type === "ul") {
        last.lines.push(content);
      } else {
        blocks.push({ type: "ul", lines: [content] });
      }
      continue;
    }

    const last = blocks[blocks.length - 1];
    if (last && last.type === "p") {
      last.lines.push(trimmed);
    } else {
      blocks.push({ type: "p", lines: [trimmed] });
    }
  }

  return (
    <div className="space-y-2.5 text-sm leading-6 text-slate-700 dark:text-slate-200">
      {blocks.map((block, bIdx) => {
        if (block.type === "table") {
          return (
            <div
              key={bIdx}
              className="overflow-x-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
            >
              <table className="w-full border-collapse text-left text-xs">
                <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-slate-600 dark:text-slate-300">
                  <tr>
                    {block.headers.map((h, hIdx) => (
                      <th key={hIdx} className="px-3 py-2 font-semibold">
                        {renderInline(h)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {block.rows.map((row, rIdx) => (
                    <tr key={rIdx}>
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className="px-3 py-2 align-top">
                          {renderInline(cell)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }

        if (block.type === "ul") {
          return (
            <ul key={bIdx} className="list-disc space-y-1.5 pl-5">
              {block.lines.map((line, lIdx) => {
                const flattened = formatFlattenedPipes(line);
                if (flattened) {
                  return (
                    <li key={lIdx} className="space-y-1">
                      {flattened.map((seg, sIdx) => (
                        <span
                          key={sIdx}
                          className={
                            sIdx === 0
                              ? "block"
                              : "block rounded border-l-2 border-slate-300 bg-[var(--bg-surface)]/70 px-2.5 py-1 text-xs leading-5 text-slate-600 dark:border-slate-600 dark:text-slate-300"
                          }
                        >
                          {renderInline(seg)}
                        </span>
                      ))}
                    </li>
                  );
                }
                return <li key={lIdx}>{renderInline(line)}</li>;
              })}
            </ul>
          );
        }

        return (
          <p key={bIdx}>
            {block.lines.map((line, lIdx) => {
              const flattened = formatFlattenedPipes(line);
              if (flattened) {
                return (
                  <span key={lIdx} className="block space-y-1">
                    {flattened.map((seg, sIdx) => (
                      <span
                        key={sIdx}
                        className={
                          sIdx === 0
                            ? "block"
                            : "block rounded border-l-2 border-slate-300 bg-[var(--bg-surface)]/70 px-2.5 py-1 text-xs leading-5 text-slate-600 dark:border-slate-600 dark:text-slate-300"
                        }
                      >
                        {renderInline(seg)}
                      </span>
                    ))}
                  </span>
                );
              }
              return (
                <Fragment key={lIdx}>
                  {lIdx > 0 && " "}
                  {renderInline(line)}
                </Fragment>
              );
            })}
          </p>
        );
      })}
    </div>
  );
}
