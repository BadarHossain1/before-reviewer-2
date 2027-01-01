import { plain } from "@/lib/numbers";
import type { Block } from "@/lib/paper";
import { counted, linesOf, listWords, quote, type Line } from "./scan";
import type { Check, Finding, Quote } from "./types";

/** Known to almost every reader, so nobody explains them. */
const KNOWN = new Set(`
AI AIDS AM ANOVA ANCOVA API ASCII BC BMI BP BSA CA CC CD CDC CEO CI CO COVID CPU CSV CT DC DNA DOI DVD ECG EEG ELISA EMBASE ERC EU FDA FAQ GB GBP GDP GHz GIS GPS GPU
HIV HPLC HR HTML HTTP IBM ICU ID IEEE IL IQ IQR IRB ISBN ISO IT IU JSON KB LED LLC LTD MANOVA MATLAB MB MD MEDLINE MHz MPa MRI MSc NA NASA NATO NC NCBI NGO NHS NIH NMR NY OECD OR
PBS PC PCR PDF PH PhD PI PM PMC PMID PNG POST PRISMA PROSPERO PVC QR RAM RCT RGB RNA ROC RPM RR SARS SAS SD SDS SE SEM SPSS SQL STATA STD TB TM TV UK UN UNESCO UNICEF URL US USA USB USD UTC UV VS WHO XML
CC BY ND NC SA AND NOT THE FOR WITH TABLE FIGURE FIG NOTE KEY ALL
APC BALB BCA DAPI EDTA FITC GAPDH HE HEK HRP IgA IgE IgG IgM KEGG PE RT SYBR TGF TNF`.trim().split(/\s+/));
const SHORT = /(?<![\p{L}\d./@_#-])([A-Z](?:[a-z]?[A-Z]){1,6})(s?)(?![\p{L}\d_@]|\.\w|-[A-Z]?\d)/gu;
const ROMAN = /^[IVXLCDM]+$/;
/** Less than this, and a reader hardly notices. */
const LEAST_USES = 3;
/** Names of people, money and rules often use initials that need no explaining. */
const OTHER_SECTION = /contribut|acknowledg|funding|conflict|interest|ethic|availab|abbreviation|consent|supplement|appendix|author/i;

interface Use { short: string; line: Line; start: number }

export const checkShortForms: Check = (paper) => {
  const lines = linesOf(paper).filter((l) => l.part !== "references");
  const headings = new Set(paper.blocks.filter((b) => b.kind === "heading").map((b) => b.text));
  const everything = lines.map((l) => l.text).join("\n");
  const ordinary = new Set(everything.toLowerCase() === everything ? [] : everything.match(/\b[a-z]{2,7}\b/g));

  const uses = new Map<string, Use[]>();
  for (const line of lines) {
    if (line.part === "front" || line.inTable || headings.has(line.text) || OTHER_SECTION.test(line.place.section)) continue;
    for (const m of plain(line.text).matchAll(SHORT)) {
      const short = m[1];
      if (KNOWN.has(short) || ROMAN.test(short) || ordinary.has(short.toLowerCase())) continue;
      uses.set(short, [...(uses.get(short) ?? []), { short, line, start: m.index }]);
    }
  }

  const kindOf = new Map(paper.blocks.map((b): [string, Block["kind"]] => [b.text, b.kind]));
  const never: Short[] = [], twice: Short[] = [];
  for (const [short, all] of uses) {
    const places = lines.flatMap((line) => explanations(short, line));
    const body = all.filter((u) => u.line.part === "body");
    const inText = places.filter((p) => p.full && p.line.part === "body" && kindOf.get(p.line.text) === "paragraph");
    const as = (list: { line: Line; start: number }[]): Short => ({ short, times: list.length, quotes: list.map((u) => quote(u.line, u.start, short.length)) });
    if (places.length === 0 && body.length >= LEAST_USES) never.push(as(body));
    if (inText.length >= 2) twice.push(as(inText));
  }
  return {
    check: "short-forms", looked: `We looked at ${counted(uses.size, "short form")}.`,
    findings: [
      ...together(never, (s) => `"${s.short}" is used ${s.times} times but never explained.`, "are used but never explained",
        "Readers from other fields may not know it. Write it in full the first time."),
      ...together(twice, (s) => `"${s.short}" is explained ${s.times} times.`, "are explained more than once",
        "Explain it once, the first time you use it. After that, the short form is enough."),
    ],
  };
};

interface Short { short: string; times: number; quotes: Quote[] }

/** One result for all of them, so that a paper full of short forms does not bury the other results. */
function together(list: Short[], one: (s: Short) => string, many: string, why: string): Finding[] {
  if (list.length === 0) return [];
  list.sort((a, b) => b.times - a.times);
  const names = list.map((s) => s.short);
  const shown = names.length > 10 ? `${names.slice(0, 9).join(", ")} and ${names.length - 9} more` : listWords(names);
  return [{
    check: "short-forms", level: "check", why,
    message: list.length === 1 ? one(list[0]) : `${counted(list.length, "short form")} ${many}: ${shown}.`,
    quotes: list.length === 1 ? list[0].quotes.slice(0, 3) : list.map((s) => s.quotes[0]),
  }];
}

/** Places where a short form stands next to its long form. `full` means the first letters match. */
function explanations(short: string, line: Line): { line: Line; start: number; full: boolean }[] {
  const s = short.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const found: { line: Line; start: number; full: boolean }[] = [];
  // long short-term memory (LSTM)
  for (const m of line.text.matchAll(new RegExp(`[(\\[][^()\\[\\]]{0,40}?(?<![\\p{L}\\d])${s}s?(?![\\p{L}\\d])`, "gu"))) {
    const before = line.text.slice(Math.max(0, m.index - 120), m.index);
    found.push({ line, start: m.index + m[0].lastIndexOf(short), full: /^[(\[]\S{0,3}$/.test(m[0].slice(0, m[0].lastIndexOf(short))) && lettersMatch(short, before.split(/[.;:]\s/).at(-1)!) });
  }
  // LSTM (long short-term memory), "LSTM, long short-term memory", "LSTM = long ...", "LSTM: long ..."
  for (const m of line.text.matchAll(new RegExp(`(?<![\\p{L}\\d])${s}s?\\s*(?:[(\\[=:,|–—-]|stands for|means|refers to|denotes|is short for)\\s*([^()\\[\\];|]{3,80})`, "gu"))) {
    if (m[1][0].toLowerCase() === short[0].toLowerCase()) found.push({ line, start: m.index, full: /[(\[]/.test(m[0][m[0].length - m[1].length - 1]) });
  }
  return found;
}

/** Do the letters of LSTM appear, in order, as first letters in "long short-term memory"? */
function lettersMatch(short: string, before: string): boolean {
  const firsts = before.split(/[\s/-]+/).filter(Boolean).slice(-(short.length + 3)).map((w) => w[0].toLowerCase());
  let i = 0;
  for (const letter of short.toLowerCase()) {
    const at = firsts.indexOf(letter, i);
    if (at === -1) return false;
    i = at + 1;
  }
  return true;
}
