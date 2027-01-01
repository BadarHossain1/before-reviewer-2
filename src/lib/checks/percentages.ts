import { findNumbers, plain } from "@/lib/numbers";
import type { Paper } from "@/lib/paper";
import { counted, linesOf, quote } from "./scan";
import type { Check, Finding, Quote } from "./types";

const N = String.raw`(?<![\d.,])(\d{1,3}(?:,\d{3})+|\d+)(?![\d.]*\d)`;
const P = String.raw`(\d{1,3}(?:\.\d+)?)\s?%`;
const OF = String.raw`\s*(?:\/|\bof\b|\bout of\b)\s*(?:(?:the|all|these|our)\s+)?`;
/** Each pattern, with the order in which it gives the part, the whole and the percentage. */
const PATTERNS: [RegExp, [number, number, number]][] = [
  [new RegExp(String.raw`${N}${OF}${N}(?:\s+[a-z-]+){0,3}\s*\(\s*${P}\s*\)?`, "g"), [1, 2, 3]], // 45 of 120 dogs (37.5%)
  [new RegExp(String.raw`${N}\s*\(\s*${P}\s*\)\s*(?:of|out of)\s*(?:(?:the|all|these|our)\s+)?${N}`, "g"), [1, 3, 2]], // 45 (37.5%) of 120
  [new RegExp(String.raw`${P}\s*\(\s*${N}${OF}${N}\s*\)?`, "g"), [2, 3, 1]], // 37.5% (45/120)
  [new RegExp(String.raw`${N}\s*\/\s*${N}\s*[,;:=]\s*${P}`, "g"), [1, 2, 3]], // 45/120, 37.5%
];
const WHY = "We divided the two numbers and got a different percentage.";

interface Sum { part: number; whole: number; percent: string }

const toNumber = (text: string) => Number(text.replace(/,/g, ""));
const decimals = (percent: string) => percent.split(".")[1]?.length ?? 0;
/** Allows for rounding up, rounding down, and cutting off the last digit. */
const agrees = ({ part, whole, percent }: Sum) => Math.abs((100 * part) / whole - Number(percent)) <= 10 ** -decimals(percent) + 1e-9;
const sayRight = ({ part, whole, percent }: Sum) => {
  const right = ((100 * part) / whole).toFixed(Math.max(1, decimals(percent)));
  return `${part.toLocaleString("en-US")} out of ${whole.toLocaleString("en-US")} is ${right}%, not ${percent}%.`;
};

/** Percentages that can be worked out again from the numbers beside them. */
export const checkPercentages: Check = (paper) => {
  const wrong: { sum: Sum; quote: Quote }[] = [];
  let sums = 0;
  for (const line of linesOf(paper)) {
    const seen: [number, number][] = [];
    for (const [pattern, [a, b, c]] of PATTERNS) {
      for (const m of plain(line.text).matchAll(pattern)) {
        const end = m.index + m[0].length;
        const sum = { part: toNumber(m[a]), whole: toNumber(m[b]), percent: m[c] };
        const isDate = m[0].includes("/") && sum.part <= 12 && sum.whole >= 1900 && sum.whole < 2100;
        if (seen.some(([s, e]) => m.index < e && end > s) || sum.whole === 0 || sum.part > sum.whole || isDate) continue;
        // "1 of 3 (20%)" is often a label, not a sum.
        if (sum.whole < 5 && !agrees(sum)) continue;
        seen.push([m.index, end]);
        sums++;
        if (!agrees(sum)) wrong.push({ sum, quote: quote(line, m.index, m[0].trimEnd().length) });
      }
    }
  }
  const tables = inTables(paper);
  sums += tables.sums;
  return {
    check: "percentages", findings: [...inText(paper, wrong), ...tables.findings],
    looked: sums === 0 ? "We found no percentages that could be recalculated." : `We recalculated ${counted(sums, "percentage")}.`,
  };
};

/** When the same total is wrong again and again, say so once, and name the total that fits. */
function inText(paper: Paper, wrong: { sum: Sum; quote: Quote }[]): Finding[] {
  const findings: Finding[] = [];
  const done = new Set<number>();
  for (const { sum, quote } of wrong) {
    if (done.has(sum.whole)) continue;
    const group = wrong.filter((w) => w.sum.whole === sum.whole);
    const fits = (whole: number) => group.filter((w) => agrees({ ...w.sum, whole })).length >= Math.max(3, group.length * 0.8);
    const right = group.length < 3 ? undefined
      : linesOf(paper).flatMap((l) => findNumbers(l.text)).find((n) => n.step === 1 && !n.percent && n.value !== sum.whole && fits(n.value))?.value;
    if (right === undefined) {
      findings.push({ check: "percentages", level: "fix", message: sayRight(sum), why: WHY, quotes: [quote] });
      continue;
    }
    done.add(sum.whole);
    findings.push({
      check: "percentages", level: "fix",
      message: `${group.length} percentages do not fit "out of ${sum.whole.toLocaleString("en-US")}". They would fit ${right.toLocaleString("en-US")}.`,
      why: "The same total seems to be wrong in many places.", quotes: group.map((w) => w.quote),
    });
  }
  return findings;
}

/** Could both rows be shares of one smaller group? 30 (60.0) and 20 (40.0) are both out of 50. */
function sameWhole(a: Sum, b: Sum): boolean {
  const range = ({ part, percent }: Sum) => {
    const slack = 10 ** -decimals(percent);
    return [(100 * part) / (Number(percent) + slack), (100 * part) / Math.max(Number(percent) - slack, 1e-9)];
  };
  const [lowA, highA] = range(a), [lowB, highB] = range(b);
  return lowA <= highB && lowB <= highA;
}

/** Columns headed "(n = 120)" with cells like "45 (37.5)". We only speak up when the rest of the column agrees with n. */
function inTables(paper: Paper): { sums: number; findings: Finding[] } {
  const findings: Finding[] = [];
  let sums = 0;
  for (const table of paper.tables) {
    for (let column = 1; column < (table.rows[0]?.length ?? 0); column++) {
      const head = table.rows.slice(0, 3).map((r) => /\bn\s*=\s*(\d[\d,]*)/i.exec(plain(r[column] ?? ""))?.[1]).find(Boolean);
      if (!head) continue;
      const cells = table.rows.flatMap((row) => {
        if (/\b(?:mean|median|sd|iqr|average)\b/i.test(row[0])) return [];
        const m = /^\s*(\d[\d,]*)\s*\(\s*(\d{1,3}(?:\.\d+)?)\s*%?\s*\)\s*$/.exec(plain(row[column] ?? ""));
        return m && Number(m[2]) <= 100 ? [{ row, sum: { part: toNumber(m[1]), whole: toNumber(head), percent: m[2] } }] : [];
      });
      const off = cells.filter((c) => !agrees(c.sum));
      if (cells.length < 5 || off.length > cells.length / 5) continue;
      sums += cells.length;
      for (const { row, sum } of off) {
        if (off.some((o) => o.sum !== sum && sameWhole(o.sum, sum))) continue;
        const start = row.slice(0, column).join(" | ").length + 3;
        findings.push({
          check: "percentages", level: "check", message: `${table.label ?? "A table"}: ${sayRight(sum)}`,
          why: `The other percentages in this column match n = ${head}. This one does not. Some answers may be missing for this row.`,
          quotes: [quote({ text: row.join(" | "), place: table.place }, start, row[column].length)],
        });
      }
    }
  }
  return { sums, findings };
}
