import { anySquares, citations, citesInBrackets, squareCitations } from "@/lib/citations";
import { firstAuthor, nameCitations, simple } from "@/lib/name-citations";
import type { Block, Paper } from "@/lib/paper";
import { joinEntries, twice } from "@/lib/reference-list";
import { counted, linesOf, listNumbers, listWords, quote, type Line } from "./scan";
import type { Check, CheckResult, Finding } from "./types";

const NUMBERED = /^\s*(?:\[(\d{1,3})\]|\((\d{1,3})\)|(\d{1,3})(?:[.)\]]|\s))\s*\D/;
const skip = (skipped: string): CheckResult => ({ check: "references", findings: [], skipped });
const whole = (block: Block) => quote(block, 0, block.text.length);

/** Compares the citations in the text with the reference list. */
export const checkReferences: Check = (paper) => {
  const entries = joinEntries(paper.blocks.filter((b) => b.part === "references" && b.kind === "paragraph"));
  if (entries.length === 0) return skip("We could not find a reference list.");
  const all = linesOf(paper).filter((l) => l.part !== "references");
  const lines = all.filter((l) => l.part !== "front");

  const square = lines.flatMap((line) => squareCitations(line.text).map((c) => ({ ...c, line })));
  const bodyTexts = lines.filter((l) => !l.inTable).map((l) => l.text);
  // A paper that cites by number cites most of 1 to 5.
  const inSquares = [1, 2, 3, 4, 5].filter((n) => square.some((c) => c.numbers.includes(n))).length >= 3;
  if (!inSquares && !citesInBrackets(bodyTexts)) return byName(paper, entries, all);
  // Numbers in brackets can also be equations or settings. A list with no numbers, and many "(Smith et al., 2020)", tells us so.
  const numbered = entries.filter((e) => NUMBERED.test(e.text)).length >= entries.length * 0.6;
  if (!numbered && lines.flatMap((l) => nameCitations(l.text)).filter((c) => c.isSure).length >= 8) return byName(paper, entries, all);
  return byNumber(paper, entries, all, inSquares ? square : lines.flatMap((line) => citations(line.text).map((c) => ({ ...c, line }))), inSquares);
};

function byNumber(paper: Paper, entries: Block[], all: Line[], cited: { start: number; end: number; numbers: number[]; line: Line }[], inSquares: boolean): CheckResult {
  // Word can number the list by itself. Then the numbers are not in the text, and we count the lines instead.
  const written = entries.flatMap((e, i) => { const m = NUMBERED.exec(e.text); return m ? [{ n: Number(m[1] ?? m[2] ?? m[3]), i }] : []; });
  const isWritten = written.length >= entries.length * 0.6;
  // In a PDF the numbers are always printed. If we do not see them, we did not read the list well.
  if (paper.source === "pdf" && !isWritten) return skip("We could not read the numbers of the reference list in this PDF. Word gives a better check.");
  const list = new Map(isWritten ? written.map(({ n, i }) => [n, entries[i]]) : entries.map((e, i) => [i + 1, e]));
  const last = Math.max(...list.keys());
  // In a PDF two references can be read as one. Then the number of the second is inside the first.
  const everything = paper.source === "pdf" ? entries.map((e) => e.text).join(" ") : "";
  const isInside = (n: number) => everything !== "" && new RegExp(`(?:^|\\s)\\[?${n}(?:[\\].)]?\\s*\\p{Lu}|[\\].)]\\s*(?:v[ao]n|d[aeiu]|de[lnr]|la|le|te[nr]?|el|al)\\s)`, "u").test(everything);
  // An entry that lost its number stands between two that have one. Then the missing number may be its own.
  const placeOf = new Map(written.map(({ n, i }) => [n, i]));
  const mayHaveLostNumber = (n: number) => paper.source === "pdf" && (n > last ? placeOf.get(last) !== entries.length - 1 : placeOf.get(n + 1) !== (placeOf.get(n - 1) ?? -9) + 1);

  const used = new Set(cited.flatMap((c) => c.numbers));
  // Before we say "never cited", every number that may be a citation counts, wherever it is.
  const maybe = new Set(all.flatMap((l) => [
    ...anySquares(l.text).flatMap((c) => c.numbers),
    ...[...l.text.matchAll(/\[([\d\s,;]+)\?/g)].flatMap((m) => m[1].split(/[,;]/).map(Number)),
    ...[...l.text.matchAll(/(?<!\d)\^(\d{1,3}(?:[,-]\d{1,3})*)/g)].flatMap((m) => m[1].split(/[,-]/).map(Number)),
  ]));
  const notFound = [...list.keys()].filter((n) => !used.has(n));
  if (notFound.length > list.size / 2) return skip("We could not match the citations in this paper with its reference list.");
  const unused = notFound.filter((n) => !maybe.has(n)).sort((a, b) => a - b);

  const lost = paper.source === "pdf" ? [...used].filter((n) => n <= last + 20 && !list.has(n) && !isInside(n)) : [];
  if (lost.length > 2) return skip("We could not read the whole reference list in this PDF. Word gives a better check.");

  const findings: Finding[] = [];
  const shown = new Set<number>();
  for (const c of cited) {
    // Brackets also hold counts, settings and ranges: "(53)", "[5, 256]" and "39 [33-42] years".
    const far = Math.max(...c.numbers) > last + (inSquares ? 20 : 5);
    const isRange = c.numbers.length > 1 && /\d\s*$/.test(c.line.text.slice(0, c.start));
    if (c.line.inTable || (far && (!inSquares || c.numbers.length > 1)) || isRange) continue;
    for (const n of c.numbers) {
      if (list.has(n) || shown.has(n) || isInside(n) || mayHaveLostNumber(n)) continue;
      shown.add(n);
      const places = cited.filter((o) => !o.line.inTable && o.numbers.includes(n));
      findings.push({
        check: "references", level: isWritten && inSquares && paper.source === "docx" ? "fix" : "check",
        message: n > last ? `Reference ${n} is cited, but the list ends at ${last}.` : `Reference ${n} is cited, but it is not in the list.`,
        why: "A reference may have been removed from the list, or the numbers were not updated.",
        quotes: places.map((o) => quote(o.line, o.start, o.end - o.start)),
      });
    }
  }
  // In a PDF, small raised numbers can get lost. If many seem to be never cited, the fault is probably ours.
  const tooMany = paper.source === "pdf" && unused.length > Math.max(3, list.size * 0.1);
  if (unused.length > 0 && !tooMany) {
    const one = unused.length === 1;
    findings.push({
      check: "references", level: "check",
      message: `${one ? "Reference" : "References"} ${listNumbers(unused)} ${one ? "is" : "are"} in the list but never cited.`,
      why: "Most journals want every reference in the list to be cited in the text.",
      quotes: unused.map((n) => whole(list.get(n)!)),
    });
  }
  const inOrder = [...list.entries()].sort(([x], [y]) => x - y);
  findings.push(...sameWork(inOrder.map(([, e]) => e), (i) => `${inOrder[i][0]}`));
  return { check: "references", findings, looked: `We matched ${counted(list.size, "reference")} with ${counted(cited.length, "place")} where you cite them.${tooMany ? " We could not read every citation in this PDF, so we cannot say which references are never cited." : ""}` };
}

/** Entries that are in the list two times, and entries that share a DOI by mistake. */
function sameWork(entries: Block[], name?: (i: number) => string): Finding[] {
  const pairs = twice(entries);
  const quotes = (list: typeof pairs) => list.flatMap(({ a, b }) => [whole(entries[a]), whole(entries[b])]);
  const same = pairs.filter((p) => !p.onlyDoi), doi = pairs.filter((p) => p.onlyDoi);
  const findings: Finding[] = doi.map((p) => ({
    check: "references", level: "check", message: name ? `References ${name(p.a)} and ${name(p.b)} have the same DOI.` : "Two references have the same DOI.",
    why: "They look like different works, so one of them may have the wrong DOI.", quotes: quotes([p]),
  }));
  if (same.length > 0) {
    findings.push({
      check: "references", level: "check",
      message: same.length > 1 ? `${same.length} references seem to be in the list twice${name ? `: ${listWords(same.map((p) => `${name(p.a)} (also ${name(p.b)})`))}` : ""}.`
        : name ? `References ${name(same[0].a)} and ${name(same[0].b)} look like the same work.` : "Two references look like the same work.",
      why: "The same work seems to be in the list two times. Keep one, and use it in every place.", quotes: quotes(same),
    });
  }
  return findings;
}

function byName(paper: Paper, entries: Block[], all: Line[]): CheckResult {
  const cited = all.filter((l) => l.part !== "front").flatMap((line) => nameCitations(line.text).map((c) => ({ ...c, line })));
  const sure = cited.filter((c) => c.isSure);
  if (sure.length < 5) return skip("We could not see how this paper cites its references.");

  const list = ` ${simple(entries.map((e) => e.text).join(" "))} `;
  const squeezed = list.replace(/[^a-z]/g, "");
  const starts = entries.map((e) => ({ entry: e, name: firstAuthor(e.text), years: e.text.match(/(?:19|20)\d\d/g) ?? [] }));
  /** The years that stand after this name in the list. Undefined if the name is not there. */
  const yearsFor = (name: string): string[] | undefined => {
    const key = ` ${simple(name)} `;
    const years: string[] = [];
    let at = list.indexOf(key), isThere = false;
    for (; at >= 0; at = list.indexOf(key, at + 1)) {
      isThere = true;
      years.push(...(list.slice(Math.max(0, at - 60), at + 900).match(/(?:19|20)\d\d/g) ?? []));
    }
    return isThere ? years : undefined;
  };
  // "van der Berg" can be in the list as "Berg", and "Gomez-Ruiz" as "Gomez".
  const spellings = (name: string) => [name, name.replace(/^(?:\p{Ll}+[ -])+/u, ""), ...name.split(/[-\s]/).filter((w) => /^\p{Lu}\p{L}{2,}/u.test(w)),
    name.replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue"), name.replace(/['’]s$/, "")];

  const problems = new Map<string, { name: string; year: string; has: string[]; places: typeof cited }>();
  let matched = 0;
  for (const c of cited) {
    const known = c.names.flatMap(spellings).map(yearsFor).filter((y) => y !== undefined);
    const own = starts.filter((s) => s.name && simple(s.name) === simple(c.name));
    for (const year of c.years) {
      if (known.some((years) => years.includes(year))) { matched++; continue; }
      // Without a second name we only speak up when this author is in the list with another year.
      if (known.length === 0 ? !c.isSure || (simple(c.name).length >= 5 && squeezed.includes(simple(c.name).replace(/[^a-z]/g, ""))) : own.length === 0 || own.some((o) => o.years.length === 0)) continue;
      const key = `${simple(c.name)} ${year}`;
      const problem = problems.get(key) ?? { name: c.name, year, has: [...new Set(own.flatMap((o) => o.years.slice(0, 1)))], places: [] };
      problem.places.push(c);
      problems.set(key, problem);
    }
  }
  if (matched < 5 || problems.size > matched / 3) return skip("We could not match the citations in this paper with its reference list.");
  // One or two are missing because of the author. Many are missing because we read the PDF badly.
  if (paper.source === "pdf" && [...problems.values()].filter((p) => p.has.length === 0).length > 2) return skip("We could not read the whole reference list in this PDF. Word gives a better check.");

  const findings = [...problems.values()].map(({ name, year, has, places }): Finding => ({
    check: "references", level: "check",
    message: has.length > 0 ? `${name} ${year} is cited, but the list has ${name} from ${listNumbers(has.map(Number).sort())}.` : `${name} ${year} is cited, but we could not find ${name} in the list.`,
    why: has.length > 0 ? "One of the two years may be a typing slip, or a reference is missing from the list." : "The reference may be missing from the list, or the name is spelled in another way there.",
    quotes: [...places.map((p) => quote(p.line, p.start, p.end - p.start)), ...(has.length > 0 ? starts.filter((s) => s.name && simple(s.name) === simple(name)).slice(0, 3).map((s) => whole(s.entry)) : [])],
  }));

  const text = ` ${simple(all.map((l) => l.text).join(" "))} `;
  const isCited = (name: string, years: string[]) => spellings(name).some((spelling) => {
    const key = ` ${simple(spelling)} `;
    for (let at = text.indexOf(key); at >= 0; at = text.indexOf(key, at + 1)) {
      if (years.length === 0 || years.some((y) => text.slice(at, at + 200).includes(y))) return true;
    }
    return false;
  });
  const unused = starts.filter((s) => s.name && !isCited(s.name, s.years));
  if (unused.length > 0 && unused.length <= entries.length / 3) {
    findings.push({
      check: "references", level: "check",
      message: `${counted(unused.length, "reference")} in the list ${unused.length === 1 ? "seems" : "seem"} to be never cited.`,
      why: "We looked for the first author and the year in the text. Most journals want every reference in the list to be cited.",
      quotes: unused.map((s) => whole(s.entry)),
    });
  }
  findings.push(...sameWork(entries));
  return { check: "references", findings, looked: `We matched ${counted(entries.length, "reference")} with ${counted(cited.length, "place")} where you cite them by name and year.` };
}
