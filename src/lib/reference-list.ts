import type { Block } from "@/lib/paper";

/** In Word, a line break inside an entry makes two paragraphs. This puts them together again. */
export function joinEntries(blocks: Block[]): Block[] {
  const entries: Block[] = [];
  for (const block of blocks) {
    if (!/\p{L}{2}/u.test(block.text)) continue;
    const last = entries.at(-1);
    const goesOn = last && (/[,:;&]$/.test(last.text.trim()) || /^\s*(?:\/\/|https?:|www\.|doi\b|available\b|accessed\b|(?!(?:van|von|de[lrn]?|d[aiou]s?|la|le|te[rn]|el|al|bin|ibn)[ -])\p{Ll}{2,}\s)/u.test(block.text)) && !/^\s*[[(]?\d{1,3}[\]).]/.test(block.text);
    if (goesOn) entries[entries.length - 1] = { ...last, text: `${last.text} ${block.text}` };
    else entries.push(block);
  }
  return entries;
}

const doiOf = (text: string) => {
  // In a PDF a DOI can be cut in two: "10.1016/j. jacc.2017". Then we do not know it.
  if (/\b10\.\d{4,9}\/\S*(?:[.\-/(]\s+(?!(?:Accessed|Available|Epub|Pub[Mm]ed|PMID|PMC|URL|Crossref|Cross[Rr]ef)\b)[\dA-Za-z]|\s+[\d.-]+\S*\d)/.test(text.replace(/\bPMID.*$|\[.*$/, ""))) return undefined;
  const all = [...new Set([...text.matchAll(/\b10\.\d{4,9}\/[^\s"<>,;]+/g)].map((m) => m[0].toLowerCase().replace(/[.)\]]+$/, "")))];
  return all.length === 1 && /\/.*\d{3}/.test(all[0]) ? all[0] : undefined;
};

/** Journals, meetings and publishers have long names too. */
const NOT_A_TITLE = /\b(?:journals?|proceedings|proc|conference|conf|transactions|symposium|workshop|international|advances in|reviews?|letters|university|press|publish\w*|available|accessed|retrieved|arxiv|preprint|ieee|acm|lecture notes|https?)\b/i;

/** The title, as small letters. It stands in quotation marks, or is the first long sentence that is not a list of names. */
function titleOf(text: string): string | undefined {
  const quoted = /["“]([^"“”]{8,}?)[.,?!]?["”]/.exec(text)?.[1];
  const parts = quoted ? [quoted] : text.replace(/^\s*[[(]?\d{1,3}[\]).]?\s+/, "").split(/[.?!]\s+|\(\d{4}[a-z]?\)[.,:]?/);
  // The first part holds the names, of people or of an office.
  for (const part of quoted ? parts : parts.slice(1)) {
    const words = part.trim().split(/\s+/);
    const short = words.filter((w) => /^\p{Lu}{1,3}[.,]*$|^(?:\p{Lu}\.[,-]?)+$/u.test(w)).length;
    const commas = part.match(/,/g)?.length ?? 0;
    if (words.length < 5 || short / words.length > 0.2 || commas / words.length > 0.2 || /\bet al\b/.test(part) || NOT_A_TITLE.test(part)) continue;
    const plainTitle = part.toLowerCase().replace(/[^\p{L}\d]+/gu, " ").trim();
    return plainTitle.length >= 35 ? plainTitle : undefined;
  }
  return undefined;
}

/** Entries that are in the list two times: the same DOI, or the same first word, title and year. */
export function twice(entries: Block[]): { a: number; b: number; onlyDoi: boolean }[] {
  const seen = entries.map(({ text }): { doi?: string; title?: string; years: string[]; first?: string; url?: string } => ({
    doi: doiOf(text), url: /https?:\/\/(?!(?:dx\.)?doi\.org)\S+/.exec(text)?.[0].replace(/[.,;)]+$/, ""), title: titleOf(text), years: text.match(/\b(?:19|20)\d\d\b/g) ?? [], first: /\p{L}{2,}/u.exec(text)?.[0].toLowerCase(),
  }));
  return seen.flatMap((a, i) => {
    const j = seen.findIndex((b, k) => k > i && (a.doi && b.doi ? a.doi === b.doi : a.title !== undefined && a.title === b.title && !(a.url && b.url && a.url !== b.url) && a.first === b.first && a.years.some((y) => b.years.includes(y))));
    // The same DOI, but another year: one of the two has the wrong DOI.
    return j < 0 ? [] : [{ a: i, b: j, onlyDoi: !a.years.some((y) => seen[j].years.includes(y)) }];
  });
}
