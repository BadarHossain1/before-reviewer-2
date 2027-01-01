import type { Finding } from "@/lib/checks/types";
import type { Place } from "@/lib/paper";
import { excerpt } from "./excerpt";

export const placeName = ({ section, page }: Place) => (page ? `${section}, page ${page}` : section);

/** What needs fixing first, then the rest. */
export const inOrder = (findings: Finding[]) => [...findings].sort((a, b) => Number(a.level === "check") - Number(b.level === "check"));

/** The results as plain text, for co-authors. */
export function reportText(findings: Finding[]): string {
  const fix = findings.filter((f) => f.level === "fix").length;
  const title = findings.length === 0 ? "no slips found" : `${fix} to fix, ${findings.length - fix} to check`;
  const list = inOrder(findings).map((f, i) => [
    `${i + 1}. ${f.level.toUpperCase()}: ${f.message}`,
    `   ${f.why}`,
    ...f.quotes.map((q) => { const e = excerpt(q); return `   ${placeName(q.place)}: "${e.before}${e.slip}${e.after}"`; }),
    "",
  ].join("\n"));
  return [`Last Look: ${title}`, "", ...list, "Checked with Last Look by Before Reviewer 2. It looks for eight kinds of slips and can miss things."].join("\n");
}
