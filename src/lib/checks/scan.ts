import type { Paper, Part, Place } from "@/lib/paper";
import type { Quote } from "./types";

export interface Line { text: string; place: Place; part: Part; inTable: boolean }

/** Every line of text in the paper: headings, paragraphs, captions, footnotes and table rows. */
export function linesOf(paper: Paper): Line[] {
  return [
    ...paper.blocks.map(({ text, place, part }) => ({ text, place, part, inTable: false })),
    ...paper.tables.flatMap((t) => t.rows.map((row) => ({ text: row.join(" | "), place: t.place, part: t.part, inTable: true }))),
  ];
}

export const quote = ({ text, place }: Pick<Line, "text" | "place">, start: number, length: number): Quote =>
  ({ text, place, start, end: start + length });

/** All places where a pattern appears, each place once even if two patterns match there. */
export function findAll(line: Line, patterns: RegExp[]): { words: string; start: number }[] {
  const found: { words: string; start: number }[] = [];
  for (const pattern of patterns) {
    for (const m of line.text.matchAll(pattern)) {
      const end = m.index + m[0].length;
      if (!found.some((f) => m.index < f.start + f.words.length && end > f.start)) found.push({ words: m[0], start: m.index });
    }
  }
  return found.sort((a, b) => a.start - b.start);
}

export const counted = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

/** "2, 5 and 7" */
export const listWords = (items: (string | number)[]) =>
  (items.length === 1 ? `${items[0]}` : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`);

/** "1 to 4, 6 and 7", for numbers in order. */
export function listNumbers(numbers: number[]): string {
  const runs: number[][] = [];
  for (const n of numbers) {
    const run = runs.at(-1);
    if (run && n === run.at(-1)! + 1) run.push(n);
    else runs.push([n]);
  }
  return listWords(runs.flatMap((run): (string | number)[] => (run.length > 2 ? [`${run[0]} to ${run.at(-1)}`] : run)));
}
