import { plain } from "@/lib/numbers";
import type { Paper } from "@/lib/paper";
import { counted, linesOf, listNumbers, quote, type Line } from "./scan";
import type { Check, Finding, Quote } from "./types";

type Kind = "Figure" | "Table";
interface Mention { kind: Kind; n: number; quote: Quote; /** Not clear enough to say that something is missing. */ unsure: boolean }

const ONE = String.raw`(?:\d+(?![\d.]*\d)(?:\s?[A-Za-z](?![A-Za-z])(?:\s?[-,]\s?[A-Za-z](?![A-Za-z]))*)?|[IVX]+(?![A-Za-z]))`;
/** "Fig. 2", "Figs. 1-3", "Figure 1 - Figure 4". The name may be repeated, but only the same one. */
const mentionOf = (name: string) =>
  new RegExp(String.raw`(?<![\w-])${name}\s*\(?\s*(${ONE}(?:\s*(?:,\s*and|,|and|&|-|to)\s*(?:${name}\s*)?${ONE})*)`, "gi");
const MENTIONS: [Kind, RegExp][] = [["Figure", mentionOf(String.raw`Fig(?:ure)?s?\.?`)], ["Table", mentionOf("Tables?")]];
/** "Figure 9 of Smith et al.", "Table 9 in [12]" and "Supplementary Table 9" belong to another file. */
const ELSEWHERE_AFTER = /^\s*\)?,?\s*(?:of|in|from)\s+(?:\[|refs?\b|the (?:original|supplement)|supplement|(?:\p{Lu}\p{L}+\s+(?:et al|and|&)))/u;
const ELSEWHERE_BEFORE = /(?:(?:supplement\w*|suppl\.?|supporting|additional|online)(?: (?:materials?|information|data|files?|appendix))?(?: \d+)?|extended data|appendix)[,:]?\s*$/i;

const ROMAN: Record<string, number> = { I: 1, V: 5, X: 10 };
function toNumber(text: string): number {
  if (/^\d/.test(text)) return parseInt(text, 10);
  const values = [...text.toUpperCase()].map((c) => ROMAN[c]);
  return values.reduce((sum, v, i) => sum + (v < (values[i + 1] ?? 0) ? -v : v), 0);
}

function mentionsIn(line: Line): Mention[] {
  const text = plain(line.text);
  const all = MENTIONS.flatMap(([kind, pattern]) => [...text.matchAll(pattern)].map((m) => ({ kind, m }))).sort((a, b) => a.m.index - b.m.index);
  let elsewhere = -1; // where the last mention of another file ended
  return all.flatMap(({ kind, m }) => {
    const end = m.index + m[0].length;
    if (ELSEWHERE_AFTER.test(text.slice(end)) || ELSEWHERE_BEFORE.test(text.slice(0, m.index))) {
      elsewhere = end;
      return [];
    }
    // "Supplementary Tables 1-6 and Figs. 1-9" may mean that the figures are in the other file too.
    const maybeElsewhere = elsewhere >= 0 && /^\s*(?:,|and|&|,\s*and)\s*$/.test(text.slice(elsewhere, m.index));
    const many = /^(?:figs|figures|tables)/i.test(m[0]);
    const parts = [...m[1].matchAll(/(\d+|(?<![A-Za-z])[IVX]+(?![A-Za-z]))(.*?)(?=\d|(?<![A-Za-z])[IVX]+(?![A-Za-z])|$)/gi)].map((p) => ({ n: toNumber(p[1]), after: p[2] }));
    return parts.flatMap(({ n }, i) => {
      const before = parts[i - 1];
      const isRange = before && /(?:-|\bto\b)\s*(?:[a-z]+\.?\s*)?$/i.test(before.after) && n > before.n && n - before.n <= 20;
      const numbers = isRange ? Array.from({ length: n - before.n }, (_, k) => before.n + 1 + k) : [n];
      // In "Table 1 and 45 farms", 45 is not a table. In "Table 1 and Table 45", it is.
      const isNamed = i === 0 || many || /fig|table/i.test(before.after);
      return numbers.map((number): Mention => ({ kind, n: number, unsure: maybeElsewhere || !isNamed, quote: quote(line, m.index, m[0].trimEnd().length) }));
    });
  });
}

export const checkFiguresTables: Check = (paper) => {
  const lines = linesOf(paper).filter((l) => l.part !== "references");
  const captions = captionsOf(paper);
  const own = new Set(captions.map((c) => c.quote.text));
  // A caption starts with its own name, which is not a mention.
  const mentions = lines.flatMap((l) => mentionsIn(l).filter((m) => !(own.has(l.text) && m.quote.start === 0)));
  const findings = (["Figure", "Table"] as Kind[]).flatMap((kind) =>
    compare(kind, mentions.filter((m) => m.kind === kind), captions.filter((c) => c.kind === kind), paper.source));

  const total = (kind: Kind) => new Set(captions.filter((c) => c.kind === kind).map((c) => c.n)).size;
  return {
    check: "figures-tables", findings,
    looked: `We matched ${counted(total("Figure"), "figure")} and ${counted(total("Table"), "table")} with ${counted(mentions.filter((m) => !m.unsure).length, "mention")} in the text.`,
  };
};

function captionsOf(paper: Paper): { kind: Kind; n: number; quote: Quote }[] {
  // In a PDF, a caption can be stuck to the text above it: "...looking at us. Fig. 2 Farms in the north".
  const stuck = paper.source !== "pdf" ? [] : paper.blocks.filter((b) => b.kind !== "caption" && b.part !== "references").flatMap((b) =>
    [...plain(b.text).matchAll(/(?:^|(?<=[.)\]\d]\s))([Ff]ig|FIG|[Tt]able|TABLE)[A-Za-z]*\.?\s*(\d+)[.:|]?\s+(?=\p{Lu}\p{Ll})/gu)].map((m) =>
      ({ kind: /^t/i.test(m[1]) ? "Table" as const : "Figure" as const, n: toNumber(m[2]), quote: quote(b, m.index, m[0].trimEnd().length) })));
  return paper.blocks.filter((b) => b.kind === "caption").flatMap((b) => {
    const text = plain(b.text);
    // One line can hold two captions: "Figure 1. Map Figure 2: Plan".
    const all = [/^(fig|table)[a-z]*\.?\s*(\d+|[IVX]+(?![A-Za-z]))/i.exec(text), ...text.matchAll(/(?<=\s)(fig|table)[a-z.]*\s*(\d+)(?=\s*[-:]\s*\p{Lu})/giu)];
    return all.flatMap((m) => (m ? [{ kind: /^t/i.test(m[1]) ? "Table" as const : "Figure" as const, n: toNumber(m[2]), quote: quote(b, m.index, m[0].length) }] : []));
  }).concat(stuck);
}

function compare(kind: Kind, mentions: Mention[], captions: { n: number; quote: Quote }[], source: Paper["source"]): Finding[] {
  const sure = new Map(mentions.filter((m) => !m.unsure).toReversed().map((m) => [m.n, m]));
  const there = new Map(captions.toReversed().map((c) => [c.n, c]));
  const mentioned = new Set(mentions.map((m) => m.n));
  const result = (level: Finding["level"], message: string, why: string, quotes: Quote[]): Finding => ({ check: "figures-tables", level, message, why, quotes });

  if (there.size === 0) {
    if (sure.size === 0) return [];
    const name = kind.toLowerCase();
    return [result("check", `The text mentions ${counted(sure.size, name)}, but we found no ${name} captions in this file.`,
      `If your ${name}s are in a separate file, you can ignore this.`, [[...sure.values()].at(-1)!.quote])];
  }
  const numbers = [...sure.keys()].sort((a, b) => a - b);
  const missing = numbers.filter((n) => !there.has(n)).map((n) =>
    result(source === "docx" ? "fix" : "check", `${kind} ${n} is mentioned, but this file has no caption for it.`,
      `Maybe the ${kind.toLowerCase()} was removed, or its number changed.`, [sure.get(n)!.quote]));
  const quiet = [...there.keys()].sort((a, b) => a - b).filter((n) => !mentioned.has(n));
  const unused = quiet.length === 0 ? [] : [result("check",
    `${quiet.length === 1 ? kind : `${kind}s`} ${listNumbers(quiet)} ${quiet.length === 1 ? "is" : "are"} never mentioned in the text.`,
    `Most journals ask you to mention every ${kind.toLowerCase()} in the text.`, quiet.map((n) => there.get(n)!.quote))];
  const gaps = Array.from({ length: Math.max(...there.keys()) }, (_, i) => i + 1).filter((n) => !there.has(n) && !mentioned.has(n)).map((n) =>
    result("check", `The numbering jumps over ${kind} ${n}.`, "A number may have been skipped when something was removed.", []));
  return [...missing, ...unused, ...gaps];
}
