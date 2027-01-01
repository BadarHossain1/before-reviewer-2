// Small helpers shared by the tests of the checks.
import { buildPaper, type Paper, type RawItem } from "@/lib/paper";
import type { Check } from "./types";

/** A paper whose body is these paragraphs. Use "# Title" for a heading. */
export function paperOf(...lines: (string | string[][])[]): Paper {
  return buildPaper("docx", lines.map((line): RawItem => {
    if (typeof line !== "string") return { type: "table", rows: line };
    return line.startsWith("# ") ? { type: "heading", text: line.slice(2) } : { type: "paragraph", text: line };
  }));
}

/** Results as short lines: "fix: message". */
export const results = (check: Check, paper: Paper) => check(paper).findings.map((f) => `${f.level}: ${f.message}`);

/** The exact words each result points at. */
export const marked = (check: Check, paper: Paper) =>
  check(paper).findings.flatMap((f) => f.quotes.map((q) => q.text.slice(q.start, q.end)));
