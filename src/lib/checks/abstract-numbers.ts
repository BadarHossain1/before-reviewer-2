import { findNumbers, plain, type NumberToken } from "@/lib/numbers";
import type { Block } from "@/lib/paper";
import { aboutInText, bodyNumbers, digitsOf, isFurniture, makeScorer, type Seen } from "./body-numbers";
import { counted } from "./scan";
import type { Check, Finding, Quote } from "./types";

const ROUGHLY_BEFORE =
  /(?:\b(?:about|approximately|approx\.?|around|nearly|almost|over|more than|some|roughly|up to|at least|under|less than)|[~≈<>≥≤])\s*$/i;
const CALCULATED =
  /\b(?:by|improv\w*|increas\w*|decreas\w*|reduc\w*|higher|lower|differ\w*|gains?|drop\w*|declin\w*|faster|slower|more|less|fewer|average|mean|total)\b/i;
const WHY = "Every number in the abstract should also appear in the paper itself. We cannot read numbers inside pictures.";
const WHY_ALIKE = "The abstract and the paper seem to describe the same thing with slightly different numbers.";

/**
 * How well two places must match. Chosen on the "tune" papers with `npm run prove`.
 * floor: a short exact number that fits worse than this is probably about something else.
 * short: how many digits still count as short. Longer numbers rarely turn up twice by chance.
 * least: the lowest fit that counts as "about the same thing".
 * lead: how much better a swapped look-alike must fit than the exact number before we mention it.
 * digitLead: the same, when one digit is different. This is often just another result, so it needs more.
 * show: the lowest fit for naming a look-alike when the number is missing.
 * strong: the lowest fit for a look-alike when the number itself is in the paper, but about something else.
 */
export const LIMITS = { floor: 4, short: 2, least: 5, lead: 3, digitLead: 6, show: 3, strong: 6 };
/** In a very short paper, shared words say too little, so any exact number counts. */
const SHORT_PAPER = 40;

type Scorer = ReturnType<typeof makeScorer>;

export const checkAbstractNumbers: Check = (paper) => {
  const abstract = paper.blocks.filter((b) => b.part === "abstract");
  if (abstract.length === 0) {
    return { check: "abstract-numbers", findings: [], skipped: "We could not find an abstract." };
  }

  const seen = bodyNumbers(paper);
  const compared = abstract.flatMap((b) => findNumbers(b.text).filter((n) => matters(n, b.text))).length;
  return {
    check: "abstract-numbers", findings: compare(abstract, seen, makeScorer(seen)),
    looked: `We compared ${counted(compared, "number")} in your abstract with ${counted(seen.length, "number")} in your paper.`,
  };
};

/** Split out so the proof script can try many abstracts against one body quickly. */
export function compare(abstract: Block[], seen: Seen[], score: Scorer): Finding[] {
  const shortPaper = new Set(seen.map((s) => s.text)).size < SHORT_PAPER;
  const claims = abstract.flatMap((block) => {
    const numbers = findNumbers(block.text);
    return numbers.filter((n) => matters(n, block.text)).map((n) => {
      const about = aboutInText(block.text, n, numbers);
      const rough = roughen(n, block.text);
      const equal = seen.flatMap((s) => {
        const how = same(rough, s);
        return how ? [{ s, how, fit: score(about, s.about) }] : [];
      });
      // "2.8" rarely turns up by chance, but "28" does.
      const isShort = n.step === 1 && digitsOf(n.raw).replace(/^0+/, "").length <= LIMITS.short;
      const exact = equal.filter(({ how, fit }) => {
        if (shortPaper) return true;
        if (how === "loose") return fit >= LIMITS.least;
        return !isShort || fit >= LIMITS.floor;
      });
      return { n, block, about, equal, exact: exact.map((e) => e.s), fit: Math.max(-1, ...exact.map((e) => e.fit)) };
    });
  });
  // A body number that another abstract number already matches well is not a slip of this one.
  const taken = new Set(claims.filter((c) => c.fit >= LIMITS.least).flatMap((c) => c.exact));

  const findings: { order: number; finding: Finding }[] = [];
  const shown = new Set<string>();
  for (const { n, block, about, equal, exact, fit } of claims) {
    if (shown.has(n.raw)) continue;
    const alike = closest(n, about, seen.filter((s) => !taken.has(s)), score);
    const missing = exact.length === 0;
    // With an exact match somewhere, a look-alike needs strong proof: it must share a neighbouring number.
    const beaten = alike !== undefined && alike.neighbours && alike.fit >= LIMITS.least
      && alike.fit >= fit + (alike.swapped ? LIMITS.lead : LIMITS.digitLead);
    if (!missing && !beaten) continue;
    shown.add(n.raw);

    const calculated = mayBeCalculated(n, block.text);
    const other = alike && (beaten || alike.fit >= LIMITS.show || shortPaper) ? alike.seen : undefined;
    const quotes: Quote[] = [{ text: block.text, start: n.start, end: n.end, place: block.place }];
    if (other) quotes.push({ text: other.text, start: other.start, end: other.end, place: other.place });
    const elsewhere = missing && equal.some((e) => e.s.value === n.value);
    // The number is in the paper. Without a close look-alike, we have nothing that an author can act on.
    if (!(other && (alike!.neighbours || alike!.fit >= LIMITS.strong)) && equal.some(({ s }) => s.value === n.value && s.percent === n.percent && (n.range || !s.range))) continue;
    let message = `The abstract says ${n.raw.trim()}.`;
    if (!missing) message += ` In a similar place, ${other!.where} has ${other!.raw.trim()}.`;
    else {
      // Never say "not found" about a number the author can see in the paper.
      message += elsewhere
        ? " It appears again, but it seems to be about something else."
        : " We could not find it again.";
      if (other) message += ` ${other.where} has ${other.raw.trim()}.`;
      else if (calculated) message += " It may be calculated from other numbers.";
    }
    findings.push({
      order: elsewhere ? 3 : other ? 0 : calculated ? 2 : 1, // the surest first
      finding: { check: "abstract-numbers", level: "check", message, why: missing ? WHY : WHY_ALIKE, quotes },
    });
  }
  findings.sort((a, b) => a.order - b.order);
  return findings.map((f) => f.finding);
}

/** Leave out numbers that nobody would expect to see again. */
export function matters(n: NumberToken, text: string): boolean {
  const whole = n.step === 1 && !n.percent;
  if (whole && /^\s?(?:pages|pp\b)/.test(text.slice(n.end))) return false;
  if (whole && n.value <= 10) return false;
  if (whole && n.value >= 1900 && n.value < 2100 && !n.raw.includes(",")) return false;
  return !isFurniture(n, text);
}

/** "About 1,200" may stand for 1,214, so it is compared less strictly. */
function roughen(n: NumberToken, original: string): NumberToken {
  const before = plain(original).slice(Math.max(0, n.start - 20), n.start);
  if (n.step !== 1 || n.percent || n.value < 100 || !ROUGHLY_BEFORE.test(before)) return n;
  let step = 1;
  while (n.value % (step * 10) === 0 && step < n.value) step *= 10;
  return { ...n, step };
}

function near(a: number, b: number, step: number): boolean {
  return Math.abs(a - b) <= step / 2 + step * 1e-6;
}

/**
 * Is the abstract's number `a` the same as `b` from the body, allowing for rounding?
 * "loose" means the two differ in kind, so it only counts if both are about the same thing.
 */
function same(a: NumberToken, b: Seen): "exact" | "loose" | false {
  if (b.step <= a.step * 1.001 && near(a.value, b.value, a.step)) {
    // "40%" is not "40 years", and the end of an interval is not the main value. Table cells often leave out the sign.
    const otherKind = (a.percent !== b.percent && !b.table) || (a.step < 1 && a.range !== b.range);
    return otherKind ? "loose" : "exact";
  }
  // 84.2% and 0.842 are the same thing.
  if (a.percent && !b.percent && b.value <= 1 && b.step * 100 <= a.step * 1.001 && near(a.value, b.value * 100, a.step)) return "exact";
  if (!a.percent && a.value <= 1 && b.percent && b.step <= a.step * 100.1 && near(a.value * 100, b.value, a.step * 100)) return "exact";
  const bodyIsRounded = b.step > a.step && (b.step >= 1000 || (a.percent && b.percent) || (b.step < 1 && b.step <= a.step * 10.001));
  return bodyIsRounded && near(a.value, b.value, b.step) ? "loose" : false;
}

interface Alike { seen: Seen; fit: number; swapped: boolean; neighbours: boolean }

/** The best-fitting number that looks like a typing slip of `n`: two digits swapped, or one digit different. */
function closest(n: NumberToken, about: Set<string>, seen: Seen[], score: Scorer): Alike | undefined {
  const digits = digitsOf(n.raw);
  let best: Alike | undefined;
  for (const s of seen) {
    const other = s.digits;
    if (other.length !== digits.length || s.step !== n.step || s.range !== n.range || (s.percent !== n.percent && !s.table)) continue;
    const differs = [...digits].flatMap((d, i) => (d === other[i] ? [] : [i]));
    const swapped = differs.length === 2 && digits[differs[0]] === other[differs[1]] && digits[differs[1]] === other[differs[0]];
    if (!swapped && differs.length !== 1) continue;
    const fit = score(about, s.about);
    if (fit > 0 && (!best || fit > best.fit)) {
      best = { seen: s, fit, swapped, neighbours: [...about].some((x) => x[0] === "#" && s.about.has(x)) };
    }
  }
  return best;
}

function mayBeCalculated(n: NumberToken, text: string): boolean {
  return CALCULATED.test(`${text.slice(Math.max(0, n.start - 40), n.start)} # ${text.slice(n.end, n.end + 20)}`);
}
