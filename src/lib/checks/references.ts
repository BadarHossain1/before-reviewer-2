import { citations, citesInBrackets, squareCitations } from "@/lib/citations";
import { counted, linesOf, listNumbers, quote } from "./scan";
import type { Check, CheckResult, Finding } from "./types";

const NUMBERED = /^\s*(?:\[(\d{1,3})\]|\((\d{1,3})\)|(\d{1,3})(?:[.)\]]|\s))\s*\D/;

/** Compares reference numbers in the text with the reference list. */
export const checkReferences: Check = (paper) => {
  const skip = (skipped: string): CheckResult => ({ check: "references", findings: [], skipped });
  const entries = paper.blocks.filter((b) => b.part === "references" && b.kind === "paragraph");
  const lines = linesOf(paper).filter((l) => l.part === "abstract" || l.part === "body");

  const square = lines.flatMap((line) => squareCitations(line.text).map((c) => ({ ...c, line })));
  const bodyTexts = lines.filter((l) => !l.inTable).map((l) => l.text);
  // A paper that cites by number cites most of 1 to 5.
  const inSquares = [1, 2, 3, 4, 5].filter((n) => square.some((c) => c.numbers.includes(n))).length >= 3;
  const inRound = !inSquares && citesInBrackets(bodyTexts);
  if (entries.length === 0) return skip("We could not find a reference list.");
  if (!inSquares && !inRound) return skip("This paper does not use numbered references.");
  const cited = inSquares ? square : lines.flatMap((line) => citations(line.text).map((c) => ({ ...c, line })));

  // Word can number the list by itself. Then the numbers are not in the text, and we count the lines instead.
  const written = entries.flatMap((e, i) => { const m = NUMBERED.exec(e.text); return m ? [{ n: Number(m[1] ?? m[2] ?? m[3]), i }] : []; });
  const isWritten = written.length >= entries.length * 0.6;
  const list = new Map(isWritten ? written.map(({ n, i }) => [n, entries[i]]) : entries.map((e, i) => [i + 1, e]));
  const last = Math.max(...list.keys());
  // In a PDF two references can be read as one. Then the number of the second is inside the first.
  const everything = paper.source === "pdf" ? entries.map((e) => e.text).join(" ") : "";
  const isInside = (n: number) => everything !== "" && new RegExp(`(?:^|\\s)\\[?${n}[\\].)]?\\s*\\p{Lu}`, "u").test(everything);

  const used = new Set(cited.flatMap((c) => c.numbers));
  const unused = [...list.keys()].filter((n) => !used.has(n)).sort((a, b) => a - b);
  if (unused.length > list.size / 2) return skip("We could not match the citations in this paper with its reference list.");

  const lost = paper.source === "pdf" ? [...used].filter((n) => n <= last + 20 && !list.has(n) && !isInside(n)) : [];
  if (lost.length > 2) return skip("We could not read the whole reference list in this PDF. Word gives a better check.");

  const findings: Finding[] = [];
  const shown = new Set<number>();
  for (const c of cited) {
    // Brackets also hold counts, settings and ranges: "(53)", "[5, 256]" and "39 [33-42] years".
    const far = Math.max(...c.numbers) > last + (inRound ? 5 : 20);
    const isRange = c.numbers.length > 1 && /\d\s*$/.test(c.line.text.slice(0, c.start));
    if (c.line.inTable || (far && (inRound || c.numbers.length > 1)) || isRange) continue;
    for (const n of c.numbers) {
      if (list.has(n) || shown.has(n) || isInside(n)) continue;
      shown.add(n);
      findings.push({
        check: "references", level: isWritten && inSquares && paper.source === "docx" ? "fix" : "check",
        message: n > last ? `Reference ${n} is cited, but the list ends at ${last}.` : `Reference ${n} is cited, but it is not in the list.`,
        why: "A reference may have been removed from the list, or the numbers were not updated.",
        quotes: [quote(c.line, c.start, c.end - c.start)],
      });
    }
  }
  if (unused.length > 0) {
    const one = unused.length === 1;
    findings.push({
      check: "references", level: "check",
      message: `${one ? "Reference" : "References"} ${listNumbers(unused)} ${one ? "is" : "are"} in the list but never cited.`,
      why: "Most journals want every reference in the list to be cited in the text.",
      quotes: unused.map((n) => quote(list.get(n)!, 0, list.get(n)!.text.length)),
    });
  }
  return { check: "references", findings, looked: `We matched ${counted(list.size, "reference")} with ${counted(cited.length, "place")} where you cite them.` };
};
