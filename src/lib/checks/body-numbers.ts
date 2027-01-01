import { citations, citesInBrackets } from "@/lib/citations";
import { findNumbers, plain, type NumberToken } from "@/lib/numbers";
import type { Paper, Place } from "@/lib/paper";

/** A number somewhere in the body, with what it is about. */
export interface Seen extends NumberToken {
  text: string;
  place: Place;
  /** How we name this place to the user, such as "Table 2". */
  where: string;
  about: Set<string>;
  table: boolean;
  digits: string;
}

export const digitsOf = (raw: string) => raw.replace(/\D/g, "");

const MONTH =
  "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\b\\.?";
const MONTH_BEFORE = new RegExp(`\\b${MONTH}\\s*$`, "i");
const MONTH_AFTER = new RegExp(`^\\s*${MONTH}`, "i");
const LABEL_BEFORE =
  /\b(?:fig(?:ure)?s?|tables?|sections?|chapters?|eq(?:uation)?s?|ref(?:erence)?s?|phase|type|grade|stage|version|no)\.?\s*$/i;
const INTERVAL_AFTER = /^[\s-]*\(?(?:c\.?i\b|cri\b|ui\b|confidence|credible|prediction|uncertainty)/i;
const INTERVAL_BEFORE = /\b(?:ci|interval)s?\s*[:,(=]*\s*$/i;
const P_LEVELS = [0.05, 0.01, 0.005, 0.001, 0.0001];

/** Numbers that are part of the furniture: "95% CI", "p < 0.05", "Table 12", "12 March". */
export function isFurniture(n: NumberToken, original: string): boolean {
  const text = plain(original);
  const before = text.slice(Math.max(0, n.start - 40), n.start);
  const after = text.slice(n.end, n.end + 30);
  if (LABEL_BEFORE.test(before)) return true;
  if (n.step === 1 && !n.percent && (MONTH_BEFORE.test(before) || MONTH_AFTER.test(after))) return true;
  if (n.percent && [80, 90, 95, 99].includes(n.value) && (INTERVAL_AFTER.test(after) || INTERVAL_BEFORE.test(before))) return true;
  return P_LEVELS.includes(n.value) && /(?:\bp\b|α|\balpha\b|significan)[^.;]*$/i.test(before);
}

const ONES = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
const TEENS = ["ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const WORD_VALUES = new Map<string, number>([
  ...TEENS.map((w, i) => [w, 10 + i] as const),
  ...TENS.flatMap((t, i) => [[t, 20 + i * 10] as const, ...ONES.map((o, j) => [`${t}-${o}`, 21 + i * 10 + j] as const)]),
]);

/** Every number in the body of the paper: text, captions, footnotes and tables. */
export function bodyNumbers(paper: Paper): Seen[] {
  const seen: Seen[] = [];
  const skipCitations = citesInBrackets(paper.blocks.filter((b) => b.part === "body").map((b) => b.text));

  for (const block of paper.blocks) {
    if (block.part !== "body") continue;
    const { text, place } = block;
    const where = block.kind === "caption" ? "A caption" : place.section === "Start" ? "The text" : `"${place.section}"`;
    const add = (n: NumberToken) => {
      if (isFurniture(n, text)) return;
      seen.push({ ...n, text, place, where, about: aboutInText(text, n, numbers), table: false, digits: digitsOf(n.raw) });
    };
    const cited = skipCitations ? citations(text) : [];
    const numbers = findNumbers(text).filter((n) => !cited.some((c) => n.start >= c.start && n.end <= c.end));
    numbers.forEach(add);

    for (const m of text.matchAll(/\b[a-z]+(?:-[a-z]+)?\b/gi)) {
      const value = WORD_VALUES.get(m[0].toLowerCase());
      if (value) add({ raw: m[0], value, step: 1, percent: false, range: false, start: m.index, end: m.index + m[0].length });
    }
    // "45/120" and "45 of 120" also give a percentage.
    for (const m of plain(text).matchAll(/(\d[\d,]*)\s*(?:\/|of|out of)\s*(?:the |all )?(\d[\d,]*)/g)) {
      const [part, all] = [m[1], m[2]].map((x) => Number(x.replace(/,/g, "")));
      if (all > 0 && part <= all) {
        add({ raw: m[0], value: (100 * part) / all, step: 1e-9, percent: true, range: false, start: m.index, end: m.index + m[0].length });
      }
    }
  }

  for (const table of paper.tables) {
    if (table.part !== "body") continue;
    const caption = paper.blocks.find((b) => b.kind === "caption" && table.label && b.text.toLowerCase().startsWith(table.label.toLowerCase()));
    for (const row of table.rows) {
      const text = row.join(" | ");
      const rowNumbers = findNumbers(text);
      let start = 0;
      row.forEach((cell, column) => {
        const words = wordsIn(`${row[0]} ${table.rows[0]?.[column] ?? ""} ${table.rows[1]?.[column] ?? ""} ${caption?.text ?? ""}`);
        for (const n of findNumbers(cell)) {
          if (isFurniture(n, cell)) continue;
          const at = { ...n, start: start + n.start, end: start + n.end };
          seen.push({
            ...at, text, place: table.place, where: table.label ?? "A table",
            about: new Set([...words, ...numberNames(rowNumbers, at)]), table: true, digits: digitsOf(n.raw),
          });
        }
        start += cell.length + 3;
      });
    }
  }
  return seen;
}

/** What a number is about: the words near it, and the other numbers near it. */
export function aboutInText(text: string, n: { start: number; end: number }, all = findNumbers(text)): Set<string> {
  const from = Math.max(0, n.start - 100);
  const to = n.end + 70;
  const near = all.filter((o) => o.start >= from && o.end <= to);
  return new Set([...wordsIn(text.slice(from, n.start)), ...wordsIn(text.slice(n.end, to)), ...numberNames(near, n)]);
}

const COMMON = new Set("with that this from were have been than their which these those also most more after before between among while when both only other into over such using used show showed found study respec signif".split(" "));

function wordsIn(text: string): string[] {
  return (text.toLowerCase().match(/\p{L}{3,}/gu) ?? []).map((w) => w.slice(0, 6)).filter((w) => !COMMON.has(w));
}

function numberNames(numbers: NumberToken[], self: { start: number; end: number }): string[] {
  return numbers
    .filter((o) => (o.end <= self.start || o.start >= self.end) && (o.step < 1 || o.value > 10))
    .map((o) => `#${Number(o.value.toPrecision(12))}`);
}

/** Scores how alike two numbers' surroundings are. Rare words count more than common ones. */
export function makeScorer(seen: Seen[]): (a: Set<string>, b: Set<string>) => number {
  const places = new Map<string, Set<string>>();
  for (const s of seen) {
    for (const word of s.about) {
      let set = places.get(word);
      if (!set) places.set(word, (set = new Set()));
      set.add(s.text);
    }
  }
  const total = new Set(seen.map((s) => s.text)).size;
  const weight = (word: string) => Math.log((total + 1) / ((places.get(word)?.size ?? total) + 0.5));
  return (a, b) => {
    let score = 0;
    for (const word of a) if (b.has(word)) score += Math.max(0, weight(word));
    return score;
  };
}
