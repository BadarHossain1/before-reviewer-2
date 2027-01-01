import { plain } from "@/lib/numbers";

const IN_BRACKETS = /(?<=[\p{L}.,;:%"')]\s?)\(\d{1,3}(?:\s?[-,;]\s?\d{1,3})*\)/gu;
const SQUARE = String.raw`\[\s?\d{1,3}(?:\s*[-,;]\s*\d{1,3})*\s?\]`;
/** IEEE writes a range as "[5]-[8]". */
const IN_SQUARES = new RegExp(String.raw`${SQUARE}(?:\s*-\s*${SQUARE})?`, "g");

interface Citation { start: number; end: number; numbers: number[] }

const expand = (list: string) => list.split(/[,;]/).flatMap((part) => {
  const [from, to = from] = part.split("-").map(Number);
  return to - from < 50 ? Array.from({ length: Math.max(0, to - from) + 1 }, (_, i) => from + i) : [from, to];
});
const find = (text: string, pattern: RegExp): Citation[] =>
  [...plain(text).matchAll(pattern)].map((m) => ({ start: m.index, end: m.index + m[0].length, numbers: expand(m[0].slice(1, -1).replace(/\s*\]\s*-\s*\[\s*/, "-")) }));

/** Where a text has reference numbers in round brackets, such as "(3, 5-7)". */
export const citations = (text: string) => find(text, IN_BRACKETS).filter((c) => !c.numbers.includes(0));

/** The same in square brackets, such as "[3, 5-7]". Intervals like "IQR [6, 9]" are left out. */
export const squareCitations = (text: string) =>
  anySquares(text).filter((c) => !c.numbers.includes(0) && !(c.numbers.length > 1 && /(?:\bci|iqr|range|interval|between|scale|scores?)\s*$/i.test(text.slice(0, c.start))) && !/[=:×]\s*$|∈\s*\p{L}\s*(?:\[\d+\]\s*)*$/u.test(text.slice(0, c.start)));

/** Every number in square brackets, even if it may be something else. Use it only to say that a reference may be cited. */
export const anySquares = (text: string) => find(text, IN_SQUARES);

/** Some papers cite as "(12)". We only believe that if 1 to 5 are all cited that way. */
export function citesInBrackets(texts: string[]): boolean {
  const cited = new Set(texts.flatMap((t) => citations(t).flatMap((c) => c.numbers)));
  return [1, 2, 3, 4, 5].every((n) => cited.has(n));
}
