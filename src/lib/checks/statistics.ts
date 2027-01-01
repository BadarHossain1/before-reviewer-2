import { pOfChi2, pOfF, pOfR, pOfT } from "@/lib/distributions";
import { plain } from "@/lib/numbers";
import { counted, linesOf, quote, type Line } from "./scan";
import type { Check, Finding } from "./types";

const NUM = String.raw`-?(?:\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d*\.?\d+)`;
const DF = String.raw`\d+(?:\.\d+)?`;
const P = String.raw`\b[pP](?:\s?-?\s?values?)?\s?([=<>≤≥])\s?(\d?\.\d+)(?![\d.]*\d)(?!\s?[×x*]\s?10)`;
/** "t(28) = 2.20, p = .036", "F(1, 45) = 4.4, p < 0.05" and "χ^2(6) = 16.37, p = 0.012". */
const TEST = new RegExp(String.raw`(?<![\p{L}\d])(t|F|r|(?:χ|X|[Cc]hi|𝜒)\s?-?(?:\^?\s?2|\[2\]|²|squared?)?)\s?\(\s?(?:df\s?=\s?)?(${DF})(?:\s?,\s?(${DF}))?(?:\s?,\s?[Nn]\s?=\s?[\d,]+)?\s?\)\s?=\s?(${NUM})\s?[,;]\s?${P}`, "gu");
/** Authors often adjust a p-value, and then say so nearby. */
const ALL_RAISE = /bonferroni|holm|tukey|dunnett|benjamini|\bfdr\b|\bscheff|games-howell|multiple (?:comparison|testing)|post[- ]?hoc|greenhouse/i;
const ADJUSTED = /one[- ]?(?:tail|sided)|adjust|correct|bonferroni|holm|tukey|dunnett|benjamini|\bfdr\b|greenhouse|permutation|bootstrap|post[- ]hoc|robust|exact/i;

interface Result { shown: string; p: [low: number, high: number]; sign: string; said: number; step: number; oneSided: boolean }

const value = (text: string) => Number(text.replace(/,/g, ""));
const stepOf = (text: string) => 10 ** -(text.split(".")[1]?.length ?? 0);

function calculate(m: RegExpMatchArray): Result | undefined {
  const [, name, a, b, stat, sign, p] = m;
  const kind = /^[tFr]$/.test(name) ? name : "chi2";
  const [df1, df2, x] = [Number(a), Number(b), Math.abs(value(stat))];
  if ((kind === "F") !== Boolean(b) || df1 <= 0 || (kind === "F" && df2 <= 0) || (kind === "r" && x >= 1)) return undefined;
  const chance = (v: number) => (kind === "t" ? pOfT(v, df1) : kind === "r" ? pOfR(v, df1) : kind === "F" ? pOfF(v, df1, df2) : pOfChi2(v, df1));
  // The printed value was rounded, so the real one lies between these two.
  const half = stepOf(stat) / 2;
  const range: [number, number] = [chance(x + half), chance(Math.max(0, x - half))];
  if (!range.every((v) => v >= 0 && v <= 1)) return undefined;
  return { shown: m[0].slice(0, m[0].search(/[,;]\s?[pP](?![^(]*\))/)).trim(), p: range, sign, said: Number(p), step: stepOf(p), oneSided: kind === "t" || kind === "r" };
}

/** Could the printed p-value be right? Allows for rounding, cutting off, and one-sided tests. */
function fits({ p: [low, high], sign, said, step, oneSided }: Result): boolean {
  return [1, ...(oneSided ? [0.5] : [])].some((k) => {
    if (sign === "<" || sign === "≤") return low * k <= said;
    if (sign === ">" || sign === "≥") return high * k >= said;
    return high * k >= said - step && low * k <= said + step;
  });
}

const sayP = (p: number) => (p < 0.001 ? "less than 0.001" : `about ${p.toPrecision(2).replace(/0+$/, (z) => (p < 0.1 ? z : ""))}`);

const TO = String.raw`\s?(?:-|to|,|;|and)\s?`;
/** "0.85 (95% CI 0.80-0.90)", "OR 1.24, 95% CI: 0.75 to 2.06" and "-12.3 (95% CI = [-53.1, 28.5])". */
const INTERVAL = new RegExp(String.raw`(?:(?<![\d.,/\p{L}-])(${NUM})\s?(%?)\s?[,;]?\s?[([]?\s?)?\b9[059]\s?%\s?(?:CIs?|[Cc]onfidence [Ii]ntervals?(?: \(CI\))?)\s?[:=,]?\s?[([]?\s?(${NUM})\s?%?${TO}(${NUM})(?![\d.]*\d|\.\s\d)`, "gu");

function intervals(line: Line, isPdf: boolean): { looked: number; findings: Finding[] } {
  const findings: Finding[] = [];
  let looked = 0;
  for (const m of plain(line.text).matchAll(INTERVAL)) {
    const [low, high] = [value(m[3]), value(m[4])];
    looked++;
    const start = m.index, length = m[0].length;
    const report = (message: string, why: string) => findings.push({ check: "statistics", level: "check", message, why, quotes: [quote(line, start, length)] });
    // In some PDFs a minus sign comes out as the digit 2: "224.6 to 8.2" is really "-24.6 to -8.2".
    if (isPdf && low > high && m[3].startsWith("2")) continue;
    if (low > high) {
      // A lost minus sign makes the same picture, so we do not say which one is wrong.
      report(`This range goes from ${m[3]} to ${m[4]}, from high to low.`, "The two ends may be swapped, or a minus sign may be missing.");
      continue;
    }
    if (m[1] === undefined) continue;
    const middle = value(m[1]);
    const slack = Math.max(stepOf(m[1]), stepOf(m[3]), stepOf(m[4]));
    const inside = (v: number) => v >= low - slack && v <= high + slack;
    if (inside(middle) || inside(middle * 100) || inside(middle / 100)) continue;
    if (isPdf && (inside(-middle) || (middle >= -high - slack && middle <= -low + slack))) continue;
    report(`${m[1]}${m[2]} is outside its own range, ${m[3]} to ${m[4]}.`, "A value should lie between the two ends of its confidence interval. One of the three numbers may be a typing slip.");
  }
  return { looked, findings };
}

/** p-values that can be worked out again, and values that do not fit their own range. */
export const checkStatistics: Check = (paper) => {
  const findings: Finding[] = [];
  let tests = 0, ranges = 0;
  // Corrections make a p-value larger. If the paper uses one anywhere, a larger p-value may be right.
  const mayBeLarger = paper.blocks.some((b) => b.part !== "references" && ALL_RAISE.test(b.text));
  for (const line of linesOf(paper)) {
    if (line.part === "references" || line.part === "front") continue;
    const text = plain(line.text);
    for (const m of text.matchAll(TEST)) {
      const result = calculate(m);
      if (!result) continue;
      tests++;
      if (fits(result) || ADJUSTED.test(text.slice(Math.max(0, m.index - 250), m.index + m[0].length + 150))) continue;
      if (mayBeLarger && result.sign !== "<" && result.said > result.p[0]) continue;
      const real = (result.p[0] + result.p[1]) / 2;
      findings.push({
        check: "statistics", level: "check",
        message: `${result.shown} gives a p-value of ${sayP(real)}, but the text says p ${result.sign} ${m[6]}.`,
        why: "We worked out the p-value again from the numbers beside it. If you adjusted it or used another test, say so in the text.",
        quotes: [quote(line, m.index, m[0].length)],
      });
    }
    for (const m of text.matchAll(/(?<![\p{L}\d])[pP](?:\s?-?\s?values?)?\s?=\s?(0?\.0{3,})(?![\d.]|\s?[×x*]\s?10)/gu)) {
      findings.push({
        check: "statistics", level: "check", message: `The text says p = ${m[1]}, but a p-value is never exactly zero.`,
        why: "Programs print this when the value is very small. Most journals ask for p < 0.001.", quotes: [quote(line, m.index, m[0].length)],
      });
    }
    const range = intervals(line, paper.source === "pdf");
    ranges += range.looked;
    findings.push(...range.findings);
  }
  return {
    check: "statistics", findings: zerosOnce(findings),
    looked: tests + ranges === 0 ? "We found no test results or confidence intervals that could be recalculated."
      : `We recalculated ${counted(tests, "p-value")} and looked at ${counted(ranges, "confidence interval")}.`,
  };
};

/** "p = 0.000" is often in a paper many times. That is one result. */
function zerosOnce(findings: Finding[]): Finding[] {
  const zeros = findings.filter((f) => f.message.includes("never exactly zero"));
  if (zeros.length < 2) return findings;
  return [...findings.filter((f) => !zeros.includes(f)), { ...zeros[0], message: `${zeros.length} p-values are written as exactly zero, but a p-value is never exactly zero.`, quotes: zeros.flatMap((f) => f.quotes) }];
}
