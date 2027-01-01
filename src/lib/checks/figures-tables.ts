import { plain } from "@/lib/numbers";
import type { Paper } from "@/lib/paper";
import { counted, linesOf, listNumbers, listWords, quote, type Line } from "./scan";
import type { Check, Finding, Quote } from "./types";

type Kind = "Figure" | "Table";
/** `n` is the number as text: "2", or "5.2" in a thesis, or "A1" in an appendix. */
interface Mention { kind: Kind; n: string; quote: Quote; /** Not clear enough to say that something is missing. */ unsure: boolean }
interface Caption { kind: Kind; n: string; quote: Quote; /** Has a mark after the number and words after that. */ whole: boolean }

const DOTTED = String.raw`\d+(?:\.\d+)+`;
const ONE = String.raw`(?:${DOTTED}|[A-Z]\.?\d+(?![\d.]*\d)|\d+(?![\d.]*\d)(?:\s?[A-Za-z](?![A-Za-z])(?:\s?[-,]\s?[A-Za-z](?![A-Za-z]))*)?|[IVX]+(?![A-Za-z]))`;
/** "Fig. 2", "Figs. 1-3", "Figure 1 - Figure 4". The name may be repeated, but only the same one. */
const mentionOf = (name: string) =>
  new RegExp(String.raw`(?<![\w-])${name}\s*\(?\s*(${ONE}(?:\s*(?:,\s*and|,|and|&|-|to)\s*(?:${name}\s*)?${ONE})*)`, "gi");
const MENTIONS: [Kind, RegExp][] = [["Figure", mentionOf(String.raw`Fig(?:ure)?s?\.?`)], ["Table", mentionOf("Tables?")]];
/** "Figure 9 of Smith et al.", "Table 9 in [12]" and "Supplementary Table 9" belong to another file. */
const ELSEWHERE_AFTER = /^\s*\)?,?\s*(?:of|in|from)\s+(?:\[|refs?\b|the (?:original|supplement)|supplement|(?:\p{Lu}\p{L}+\s+(?:et al|and|&)))/u;
const ELSEWHERE_BEFORE = /(?:(?:supplement\w*|suppl\.?|supporting|additional|online)(?: (?:materials?|information|data|files?|appendix))?(?: \d+)?|extended data|appendix)[,:]?\s*$/i;

const ROMAN: Record<string, number> = { I: 1, V: 5, X: 10 };
/** One spelling for each number: "III" is "3", "A.1" is "A1" and "05" is "5". */
function nameOf(text: string): string {
  if (/^[IVX]+$/i.test(text)) {
    const values = [...text.toUpperCase()].map((c) => ROMAN[c]);
    return `${values.reduce((sum, v, i) => sum + (v < (values[i + 1] ?? 0) ? -v : v), 0)}`;
  }
  return text.toUpperCase().replace(/^([A-Z])\./, "$1").replace(/-/g, ".").split(".").map((p) => p.replace(/^0+(?=\d)/, "")).join(".");
}
/** "2", "5.2" and "A1" are three ways to number. */
const styleOf = (n: string) => n.replace(/^[A-Z]/, "A").replace(/\d+/g, "1");
/** "Table S1" is in the supplement, which is another file. */
const isSupplement = (n: string) => n.startsWith("S");
const isPlain = (n: string) => /^\d+$/.test(n);
const inOrder = (a: string, b: string) => a.localeCompare(b, "en", { numeric: true });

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
    const parts = [...m[1].matchAll(new RegExp(String.raw`(${DOTTED}|(?<![A-Za-z])[A-Z]\.?\d+|\d+|(?<![A-Za-z])[IVX]+(?![A-Za-z]))(.*?)(?=(?<![A-Za-z])[A-Z]\.?\d|\d|(?<![A-Za-z])[IVX]+(?![A-Za-z])|$)`, "gi"))]
      .map((p) => ({ n: nameOf(p[1]), after: p[2] }));
    return parts.flatMap(({ n }, i) => {
      const before = parts[i - 1];
      const isRange = before && isPlain(n) && isPlain(before.n) && /(?:-|\bto\b)\s*(?:[a-z]+\.?\s*)?$/i.test(before.after) && +n > +before.n && +n - +before.n <= 20;
      const numbers = isRange ? Array.from({ length: +n - +before.n }, (_, k) => `${+before.n + 1 + k}`) : [n];
      // In "Table 1 and 45 farms", 45 is not a table. In "Table 1 and Table 45", it is.
      const isNamed = i === 0 || many || /fig|table/i.test(before.after);
      return numbers.map((number): Mention => ({ kind, n: number, unsure: maybeElsewhere || !isNamed, quote: quote(line, m.index, m[0].trimEnd().length) }));
    });
  });
}

export const checkFiguresTables: Check = (paper) => {
  const lines = linesOf(paper).filter((l) => l.part !== "front");
  const captions = captionsOf(paper).filter((c) => !isSupplement(c.n));
  const own = new Set(captions.map((c) => c.quote.text));
  const starts = new Map<string, number>();
  const mentions = lines.flatMap((l) => mentionsIn(l).filter((m) => {
    if (isSupplement(m.n)) return false;
    if (!own.has(l.text) || m.quote.start !== 0) return true;
    // A caption starts with its own name, which is not a mention. But in a PDF, a line of text can start with "Fig. 2." too.
    // Then the same number starts two lines, and only one of them is the caption.
    const key = `${m.kind} ${m.n}`;
    starts.set(key, (starts.get(key) ?? 0) + 1);
    return paper.source === "pdf" && starts.get(key)! > 1;
  })).map((m): Mention => ({ ...m, unsure: m.unsure || isInList(paper, m.quote) || !captions.some((c) => c.kind === m.kind && styleOf(c.n) === styleOf(m.n)) && styleOf(m.n) !== "1" }));
  const findings = (["Figure", "Table"] as Kind[]).flatMap((kind) =>
    compare(kind, mentions.filter((m) => m.kind === kind), captions.filter((c) => c.kind === kind), paper));

  const total = (kind: Kind) => new Set(captions.filter((c) => c.kind === kind).map((c) => c.n)).size;
  return {
    check: "figures-tables", findings,
    looked: `We matched ${counted(total("Figure"), "figure")} and ${counted(total("Table"), "table")} with ${counted(mentions.filter((m) => !m.unsure).length, "mention")} in the text.`,
  };
};

/** "Table 9" in the title of a reference may be anything, but in an appendix after the references it counts. */
const isInList = (paper: Paper, { text }: Quote) => paper.blocks.some((b) => b.part === "references" && b.text === text);

function captionsOf(paper: Paper): Caption[] {
  // In a PDF, a caption can be stuck to the text above it: "...looking at us. Fig. 2 Farms in the north".
  const stuck = paper.source !== "pdf" ? [] : paper.blocks.filter((b) => b.kind !== "caption" && b.part !== "references").flatMap((b) =>
    [...plain(b.text).matchAll(/(?:^|(?<=[.)\]\d]\s))([Ff]ig|FIG|[Tt]able|TABLE)[A-Za-z]*\.?\s*([A-Z]?\d+(?:\.\d+)*)[.:|]?\s+(?=\p{Lu}\p{Ll})/gu)].map((m) =>
      ({ kind: /^t/i.test(m[1]) ? "Table" as const : "Figure" as const, n: nameOf(m[2]), whole: false, quote: quote(b, m.index, m[0].trimEnd().length) })));
  return paper.blocks.filter((b) => b.kind === "caption").flatMap((b) => {
    const text = plain(b.text);
    // One line can hold two captions: "Figure 1. Map Figure 2: Plan".
    const all = [/^(fig|table)[a-z]*\.?\s*([A-Z]?\.?\d+(?:[.-]\d+)*|[IVX]+(?![A-Za-z]))(\s*[.:|-]\s*\S.{8})?/i.exec(text), ...text.matchAll(/(?<=\s)(fig|table)[a-z.]*\s*(\d+(?:\.\d+)*)(?=\s*[-:]\s*\p{Lu})/giu)];
    return all.flatMap((m) => (m ? [{ kind: /^t/i.test(m[1]) ? "Table" as const : "Figure" as const, n: nameOf(m[2]), whole: Boolean(m[3]), quote: quote(b, m.index, m[0].length - (m[3]?.length ?? 0)) }] : []));
  }).concat(stuck);
}

/** A PDF can hide a caption inside a table, or put it at the end of the text beside it. Then we must not say that it is missing. */
function mayHaveCaption(paper: Paper, kind: Kind, n: string): boolean {
  if (paper.source !== "pdf") return false;
  const roman = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII", "XIII", "XIV", "XV"][Number(n)];
  const number = `(?:${n.replace(/\./g, "\\.")}${roman ? `|${roman}` : ""})`;
  const name = kind === "Table" ? "(?:Table|TABLE)" : "(?:Fig(?:ure)?\\.?|FIG(?:URE)?\\.?)";
  const capitals = kind === "Table" ? "TABLE" : "FIG(?:URE)?\\.?";
  // At the start of a cell, before a colon or a new sentence, in capitals, or as the last words of a piece of text with no full stop.
  const hidden = new RegExp(String.raw`^\s*${name}\s*${number}(?![\d.]*\d)|${name}\s*${number}\s*[:|]|${capitals}\s*${number}(?![\d.]*\d|[A-Za-z])|${name}\s*${number}\s*$|(?<=[.)\]]\s)${name}\s*${number}[.:]?\s+\p{Lu}\p{Ll}|${name}\s*${number}\s+(?!Row|Col|Panel|Section|Fig|Table)\p{Lu}\p{Ll}`, "u");
  return paper.tables.some((t) => t.rows.some((r) => r.some((c) => hidden.test(plain(c)))))
    || paper.blocks.some((b) => hidden.test(plain(b.text)));
}

function compare(kind: Kind, mentions: Mention[], captions: Caption[], paper: Paper): Finding[] {
  const sure = new Map(mentions.filter((m) => !m.unsure).toReversed().map((m) => [m.n, m]));
  const there = new Map(captions.toReversed().map((c) => [c.n, c]));
  const mentioned = new Set(mentions.map((m) => m.n));
  const name = kind.toLowerCase();
  const isPdf = paper.source === "pdf";
  const result = (level: Finding["level"], message: string, why: string, quotes: Quote[]): Finding => ({ check: "figures-tables", level, message, why, quotes });

  if (there.size === 0) {
    // In a PDF, a caption can be part of a picture, so we cannot know.
    if (sure.size === 0 || isPdf) return [];
    return [result("check", `The text mentions ${counted(sure.size, name)}, but we found no ${name} captions in this file.`,
      `If your ${name}s are in a separate file, you can ignore this.`, [[...sure.values()].at(-1)!.quote])];
  }
  // If the captions have numbers such as "5.2", then "Figure 5" may mean all of chapter 5.
  const dotted = [...there.keys()].some((n) => n.includes("."));
  const hasPart = (n: string) => [...there.keys()].some((k) => k.startsWith(`${n}.`));
  const missing = [...sure.keys()].sort(inOrder).filter((n) => !there.has(n) && !(dotted && hasPart(n)) && !mayHaveCaption(paper, kind, n)).map((n) =>
    result(isPdf || !isPlain(n) ? "check" : "fix", isPdf ? `${kind} ${n} is mentioned, but we could not find its caption.` : `${kind} ${n} is mentioned, but this file has no caption for it.`,
      `Maybe the ${name} was removed, or its number changed.`, mentions.filter((m) => m.n === n && !m.unsure).map((m) => m.quote)));
  const quiet = [...there.keys()].sort(inOrder).filter((n) => !mentioned.has(n));
  const unused = quiet.length === 0 ? [] : [result("check",
    `${quiet.length === 1 ? kind : `${kind}s`} ${quiet.every(isPlain) ? listNumbers(quiet.map(Number)) : listWords(quiet)} ${quiet.length === 1 ? "is" : "are"} never mentioned in the text.`,
    `Most journals ask you to mention every ${name} in the text.`, quiet.map((n) => there.get(n)!.quote))];

  const jumped = jumps([...there.keys()]).filter((n) => !mentioned.has(n) && !there.has(n) && !mayHaveCaption(paper, kind, n));
  const before = (n: string) => [...there.keys()].filter((k) => inOrder(k, n) < 0).sort(inOrder).at(-1);
  const gaps = jumped.length === 0 ? [] : [result("check",
    `The numbering jumps over ${jumped.length === 1 ? kind : `${kind}s`} ${jumped.every(isPlain) ? listNumbers(jumped.map(Number)) : listWords(jumped)}.`,
    "A number may have been skipped when something was removed.", jumped.flatMap((n) => { const k = before(n); return k ? [there.get(k)!.quote] : []; }))];

  // "Table 2" on two different captions. A table that goes on over the next page says "continued".
  const twice = isPdf ? [] : [...new Set(captions.filter((c) => c.whole).map((c) => c.n))].flatMap((n) => {
    const same = captions.filter((c) => c.n === n && c.whole && !/\bcont(?:inued|['’]?d|\.)/i.test(c.quote.text));
    const texts = new Map(same.map((c) => [c.quote.text.toLowerCase().replace(/[^\p{L}\d]/gu, ""), c.quote]));
    return texts.size > 1 ? [result("fix", `${texts.size} different ${name}s are called ${kind} ${n}.`, "Each one needs its own number.", [...texts.values()])] : [];
  });
  return [...missing, ...twice, ...unused, ...gaps];
}

/** Numbers that are left out: 3 in "1, 2, 4", and 5.2 in "5.1, 5.3". */
function jumps(numbers: string[]): string[] {
  const groups = new Map<string, number[]>();
  for (const n of numbers) {
    const m = /^((?:\d+\.)*|[A-Z])(\d+)$/.exec(n);
    if (m) groups.set(m[1], [...(groups.get(m[1]) ?? []), Number(m[2])]);
  }
  return [...groups].flatMap(([start, list]) => Array.from({ length: Math.max(...list) }, (_, i) => i + 1)
    // In an appendix, "Table B.8" can follow "Table A.7".
    .filter((k) => !list.includes(k) && !(start && k < Math.min(...list))).map((k) => `${start}${k}`));
}
