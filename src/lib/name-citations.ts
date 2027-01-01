// Citations by author and year, such as "(Smith et al., 2020)" and "Smith and Lee (2020)".

/** `isSure`: with "et al." or a second name it is a citation. "(January, 2020)" may be anything. */
export interface NameCitation { start: number; end: number; name: string; /** All names in it, also of the second author. */ names: string[]; years: string[]; isSure: boolean }

const PARTICLE = String.raw`(?:(?:[Vv]an|[Vv]on|[Dd]e|[Dd]el|[Dd]ella|[Dd]i|[Dd]a|[Dd]os|[Dd]u|[Ll]a|[Ll]e|[Tt]er|[Tt]en|[Dd]er|[Dd]en|[Ee]l|[Aa]l|[Bb]in|[Ii]bn)[ -])*`;
const NAME = String.raw`${PARTICLE}(?:[\p{Lu}]['’])?\p{Lu}(?=[\p{L}\p{M}]*\p{Ll})[\p{L}\p{M}]*(?:[-‐–'’]\p{L}[\p{L}\p{M}]*)*`;
const INITIALS = String.raw`(?:(?:\p{Lu}\.[ -]?){1,3} ?)?`;
const YEAR = String.raw`(?:19|20)\d\d[a-z]?(?!\d)`;
const YEARS = String.raw`${YEAR}(?:\s?(?:,|;|and|&|-|–)\s?(?:${YEAR}|[a-z](?![\p{L}])))*`;
const ET_AL = String.raw`,?\s+et\.?\s+al\b\.?(?:['’]s)?`;
const SECOND = String.raw`(?:,\s+${INITIALS}${NAME}){0,5},?\s+(?:and|&)\s+${INITIALS}${NAME}(?:['’]s)?`;

/** One part of "(Smith et al., 2020; see also Lee & Park, 2019)". */
const PART = new RegExp(String.raw`(?<![\p{L}\p{M}'’-])${INITIALS}(${NAME})(${ET_AL}|${SECOND})?,?\s+(${YEARS})(?=\s*(?:$|[,:]))`, "gu");
const ROUND = /[([]([^()[\]]{5,600})[)\]]/g;
const IN_TEXT = new RegExp(String.raw`(?<![\p{L}\p{M}'’-])${INITIALS}(${NAME})(${ET_AL}|${SECOND})\s*[([]\s?(${YEARS})(?=\s?[)\],;:])`, "gu");
/** "Similarly, Smith and Lee (2020)" */
const OPENING = /^(?:\p{Lu}\p{Ll}+ly|However|Moreover|Furthermore|Also|Later|Further|Thus|Hence|Therefore|Instead|Overall|First|Second|Third|Then|Here|Next|Meanwhile|Nevertheless|Like|Unlike|While|Following|As|By|For|Both|To|With|After|Before|When|Although)$/u;
/** Words that stand before a year but are not authors. */
const NOT_A_NAME = /^(?:January|February|March|April|May|June|July|August|September|October|November|December|Spring|Summer|Autumn|Fall|Winter|In|Since|Until|From|Table|Figure|Fig|Section|Version|Update[d]?|Accessed|Act|Law|The|And|See|Census|Report|Ministry|University|Organi[sz]ation|Association|Institute|Department|Bank|Council|Committee|Agency|Commission|Group|Team|Consortium|Collaboration|Society|Foundation|Centers?|Centres?|Office|Bureau|Statistics)$/;
/** "Cancer and Steroid Study (1986)", "Health and Safety (2020)": two words, but not two people. */
const NOT_PEOPLE = /\b(?:Health|Safety|Research|Development|Education|Science|Technology|Medicine|Food|Agriculture|Services|Affairs|Environment|Planning|Training|Family|Welfare|Population|Disease|Prevention|Control|Study|Studies|Statistics|Security|Trade|Economics|Finance|Nutrition|Sanitation|Hygiene)\b/;

const yearsOf = (text: string) => [...text.matchAll(/(?:19|20)\d\d/g)].map((m) => m[0]);

export function nameCitations(text: string): NameCitation[] {
  const found: NameCitation[] = [];
  const add = (start: number, length: number, name: string, second: string | undefined, years: string) => {
    if (NOT_A_NAME.test(name) || NOT_PEOPLE.test(name + (second ?? "")) || found.some((f) => start < f.end && start + length > f.start)) return;
    const names = [name, ...(second ?? "").matchAll(new RegExp(NAME, "gu")).map((m) => m[0])].filter((n) => !OPENING.test(n));
    if (names.length === 0) return;
    found.push({ start, end: start + length, name: names[0], names, years: yearsOf(years), isSure: second !== undefined });
  };
  for (const m of text.matchAll(ROUND)) {
    let at = m.index + 1;
    for (const part of m[1].split(";")) {
      for (const p of part.matchAll(PART)) add(at + p.index, p[0].length, p[1], p[2], p[3]);
      at += part.length + 1;
    }
  }
  for (const m of text.matchAll(IN_TEXT)) add(m.index, m[0].length, m[1], m[2], m[3]);
  return found.sort((a, b) => a.start - b.start);
}

const LETTERS: Record<string, string> = { ß: "ss", ø: "o", ł: "l", æ: "ae", œ: "oe", đ: "d", ð: "d", þ: "th", ı: "i" };
/** Small letters without accents, so that "Gómez-Ruiz" and "Gomez Ruiz" are the same. */
export const simple = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[ßøłæœđðþı]/g, (c) => LETTERS[c]).replace(/['’`´¨ˆ˜¸]/g, "").replace(/[^a-z0-9]+/g, " ").replace(/(?<=\d)(?=[a-z]{2})/g, " ").trim();

/** The name of the first author of an entry, if it is clearly a person: "Smith, J.", "Smith J," or "Jane B. Smith,". */
export function firstAuthor(entry: string): string | undefined {
  const turned = new RegExp(String.raw`^\s*(?:\[\d+\]\s*)?\p{Lu}\p{Ll}+(?:[ -]\p{Lu}\.)+\s(${NAME})(?=[.,]|\s(?:and|&)\s)`, "u").exec(entry)?.[1];
  if (turned) return turned;
  const m = new RegExp(String.raw`^\s*(${NAME}(?:[ -]${NAME})?)(?:,\s*(?:\p{Lu}\.|\p{Lu}{1,3}\b|\p{Lu}[\p{L}\p{M}-]+(?:\s\p{Lu}\.?)*(?=\s*(?:[,.;&(]|and\b)))|\s\p{Lu}{1,3}(?=[,.;:(]|\s\())`, "u").exec(entry);
  return m && !NOT_PEOPLE.test(m[1]) && !m[1].split(/\s/).some((w) => NOT_A_NAME.test(w)) ? m[1] : undefined;
}
