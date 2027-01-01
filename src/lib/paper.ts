import { citations } from "@/lib/citations";

export type Part = "front" | "abstract" | "body" | "references";
export interface Place { section: string; page?: number }

/** What every file reader produces. Everything after this is the same for Word and PDF. */
export type RawItem =
  | { type: "heading" | "paragraph" | "footnote"; text: string; page?: number }
  | { type: "table"; rows: string[][]; page?: number };

export interface Block {
  kind: "heading" | "paragraph" | "caption" | "footnote";
  text: string;
  part: Part;
  place: Place;
}
/** `label` is the table's own name, such as "Table 2". */
export interface Table { rows: string[][]; part: Part; place: Place; label?: string }

export interface Paper {
  source: "docx" | "pdf";
  blocks: Block[];
  tables: Table[];
  leftovers: { comments: number; trackedChanges: number };
  notices: string[];
}

const ABSTRACT_HEADING = /^(abstract|summary)\s*[:.]?$/i;
const ABSTRACT_INLINE = /^(?:[Aa]bstract|ABSTRACT)\s*[:.—–-]\s*\S|^ABSTRACT\s+\p{Lu}/u;
const ABSTRACT_PART =
  /^(background|introduction|context|objectives?|aims?|purpose|importance|design|setting|participants|patients|materials|methods?|methodology|results?|findings|discussion|conclusions?|interpretation|significance|funding)\b.{0,40}$/i;
const ABSTRACT_END = /^(key\s?words?|index terms|abbreviations)\b/i;
const INTRODUCTION = /^((\d+|[ivx]+)[.)]?\s+)?introduction\b.{0,20}$/i;
const REFERENCES = /^((\d+|[ivxlc]+)[.)]?\s+)?(references|bibliography|works cited|literature cited)\s*:?$/i;
const AFTER_REFERENCES = /^(appendix|appendices|supplement\w*|supporting information|annex|tables?|figures?|acknowledg\w*|funding|author contributions?)\b/i;
/** Dates, addresses and licences that journals print beside the abstract. */
const JOURNAL_LINE = /https?:|doi\.org|©|@|^(?:received|revised|accepted|published|citation|copyright|academic editors?|edited by|reviewed by)\b/i;
/** In a thesis, figures are numbered by chapter: "Figure 5.2". */
const CAPTION = /^(figure|fig\.?|table)\s*([A-Z]?\.?\d+(?:[.-]\d+)*|[IVXLC]+)([a-z]?)\s*([.:|–—-])?\s*(.*)$/i;
/** Pages that only list what is in the document. */
const CONTENTS = /^(?:(?:table of )?contents|(?:list|index) of (?:figures|tables|abbreviations|acronyms|symbols|algorithms|publications|illustrations).{0,30})$/i;
const DOTS = /(?:\.\s?){6,}|…{3,}/;
/** An entry of a reference list: it starts with a name, and has a year in it. */
const ENTRY = /^\s*(?:\[\d+\]\s*|\d+\.\s*)?\p{Lu}[\p{L}'’.-]*,?\s.{15,}\b(?:19|20)\d\d/u;
/** "Smith, Ana, and Bo Lee. 2020. ..." */
const FULL_NAMES = /^\p{Lu}[\p{L}'’ -]*(?:,\s\p{Lu}[^.]{1,250}|\sTeam)\.\s(?:19|20)\d\d[a-z]?\.\s/u;
const MAX_ABSTRACT_WORDS = 900;
const MAX_HEADING_WORDS = 25;

function captionLabel(text: string): string | undefined {
  const m = CAPTION.exec(text);
  if (!m) return undefined;
  const [, kind, number, , mark, rest] = m;
  // "Table 2. Results" and "Table 2 Results" are captions. "Table 2 shows that..." is not.
  const isCaption = mark || rest === "" || (/^[A-Z(]/.test(rest) && text.length < 300);
  if (!isCaption) return undefined;
  return `${/^t/i.test(kind) ? "Table" : "Figure"} ${number.toUpperCase()}`;
}

export function buildPaper(
  source: Paper["source"],
  items: RawItem[],
  extra: Partial<Pick<Paper, "leftovers" | "notices">> = {},
): Paper {
  const blocks: Block[] = [];
  const tables: Table[] = [];
  const hasAbstract = items.some((i) => i.type !== "table" && startsAbstract(i.text, i.type === "heading"));
  const unnamed = hasAbstract ? undefined : abstractWithNoHeading(items);
  // The first page of a PDF is full of names and addresses. They are not part of the text.
  const hasFront = source === "pdf" && items.some((i) => i.type === "heading" && INTRODUCTION.test(i.text.trim()));
  const wayToName = source === "pdf" ? sectionNames(items) : () => true;
  const bareList = items.some((i) => i.type !== "table" && REFERENCES.test(i.text.trim())) ? undefined : listWithNoHeading(items);
  let inContents = false;
  let part: Part = hasAbstract || unnamed || hasFront ? "front" : "body";
  let section = "Start";
  let partsSeen = new Set<string>();
  let abstractWords = 0;
  let lastReference = 0;
  let caption: string | undefined; // a table caption waiting for its table
  let bareTable: Table | undefined; // a table waiting for a caption below it

  for (const item of items) {
    if (item === unnamed) part = "abstract";
    if (item === bareList) { part = "references"; section = "References"; }
    // Many authors put their tables and figure captions after the reference list.
    if (part === "references" && (item.type === "table" || (item.type === "paragraph" && captionLabel(item.text.trim())))) {
      part = "body";
      section = "After the references";
    }
    if (item.type === "table") {
      const table: Table = { rows: item.rows, part, place: { section, ...page(item) }, label: caption };
      tables.push(table);
      bareTable = caption ? undefined : table;
      caption = undefined;
      continue;
    }
    const text = item.text.trim();
    if (!text) continue;
    const isHeading = item.type === "heading" && text.split(/\s+/).length <= MAX_HEADING_WORDS;

    // On the last pages of a PDF, the list of references can go on below other notes.
    const entry = source === "pdf" && !isHeading ? Number(/^\[?(\d{1,3})[\].)]\s*\p{Lu}/u.exec(text)?.[1]) : NaN;
    if (part === "references" && entry) lastReference = entry;
    else if (part === "body" && lastReference > 0 && entry === lastReference + 1) {
      part = "references";
      section = "References";
      lastReference = entry;
    }

    if (part === "front" && startsAbstract(text, isHeading)) {
      part = "abstract";
      partsSeen = new Set();
    } else if (part === "front" && !hasAbstract && !unnamed && isHeading && INTRODUCTION.test(text)) {
      part = "body";
    } else if (part === "abstract") {
      const name = text.toLowerCase().replace(/[^a-z ]/g, "").trim();
      const ends =
        ABSTRACT_END.test(text) || abstractWords > MAX_ABSTRACT_WORDS ||
        (INTRODUCTION.test(text) && abstractWords > 0) ||
        // Some papers start the introduction with no heading. Reference numbers give it away.
        (!isHeading && abstractWords >= 100 && citesOthers(text)) ||
        // An abstract with parts starts with a part name. If it started with plain text, any heading ends it.
        (isHeading && (!ABSTRACT_PART.test(text) || partsSeen.has(name) || (partsSeen.size === 0 && abstractWords > 0)));
      if (ends) part = "body";
      else if (isHeading) partsSeen.add(name);
      else abstractWords += text.split(/\s+/).length;
    } else if (part === "body" && REFERENCES.test(text)) {
      part = "references";
    } else if (part === "references" && isHeading && AFTER_REFERENCES.test(text)) {
      part = "body";
    }

    if (isHeading && wayToName(text)) section = text;
    if (isHeading || CONTENTS.test(text)) inContents = CONTENTS.test(text);
    const isContents = part !== "references" && (inContents || DOTS.test(text));
    const label = item.type === "paragraph" && !isContents ? captionLabel(text) : undefined;
    if (label?.startsWith("Table")) {
      if (bareTable) bareTable.label = label;
      else caption = label;
    } else {
      caption = undefined;
    }
    bareTable = undefined;
    // Word gives all footnotes at the very end, after the references, but they belong to the text.
    const isLateNote = item.type === "footnote" && part === "references";
    const isJournalLine = source === "pdf" && part === "abstract" && JOURNAL_LINE.test(text) && text.split(/\s+/).length < 40;
    blocks.push({
      kind: label ? "caption" : item.type === "heading" && !isHeading ? "paragraph" : item.type, text,
      part: isLateNote ? "body" : isJournalLine || isContents ? "front" : part,
      place: { section: isLateNote ? "Footnotes" : section, ...page(item) },
    });
  }

  return {
    source, blocks, tables,
    leftovers: extra.leftovers ?? { comments: 0, trackedChanges: 0 },
    notices: extra.notices ?? [],
  };
}

function startsAbstract(text: string, isHeading: boolean): boolean {
  const t = text.trim();
  return ABSTRACT_INLINE.test(t) || (ABSTRACT_HEADING.test(t) && (isHeading || /^abstract/i.test(t)));
}

/** A PDF has no real headings, only large letters. If the sections are numbered, we believe only the numbered ones. */
function sectionNames(items: RawItem[]): (text: string) => boolean {
  const isNumbered = (t: string) => /^(?:chapter\s+)?(?:\d+(?:\.\d+)*|[IVX]+|[A-Z])[.:)]?\s+\p{Lu}/iu.test(t);
  const known = (t: string) => INTRODUCTION.test(t) || REFERENCES.test(t) || ABSTRACT_HEADING.test(t) || ABSTRACT_PART.test(t) || AFTER_REFERENCES.test(t) || CONTENTS.test(t);
  const many = items.filter((i) => i.type === "heading" && isNumbered(i.text.trim())).length >= 4;
  return (t) => known(t) || (many ? isNumbered(t) : /^[\p{Lu}\d]/u.test(t));
}

/** Some papers end with their references but never say "References". Gives the first one. */
function listWithNoHeading(items: RawItem[]): RawItem | undefined {
  let first: RawItem | undefined, entries = 0, others = 0;
  for (const item of items.toReversed()) {
    if (item.type === "footnote") continue;
    if (item.type === "paragraph" && item.text.length < 900 && (ENTRY.test(item.text) || FULL_NAMES.test(item.text))) { first = item; entries++; others = 0; } else if (++others > (entries > 0 ? 1 : 4)) break;
  }
  return entries >= 8 ? first : undefined;
}

/** Some journals print the abstract with no heading. Gives its first paragraph. */
function abstractWithNoHeading(items: RawItem[]): RawItem | undefined {
  const first = items.slice(0, 60);
  // With parts: "Background: ...", then "Methods: ...".
  const starts = (i: RawItem | undefined, names: RegExp) => i?.type === "paragraph" && names.test(i.text.trim()) && i.text.length > 80;
  const part = first.findIndex((item, i) =>
    starts(item, /^(?:[Bb]ackground|BACKGROUND|[Oo]bjectives?|OBJECTIVES?|[Aa]ims?|AIMS?|[Pp]urpose|PURPOSE|[Ii]mportance|IMPORTANCE|[Ii]ntroduction|INTRODUCTION|[Cc]ontext|CONTEXT)[:.]?\s+\p{Lu}/u)
    && first.slice(i + 1, i + 5).some((next) => starts(next, /^(?:(?:materials? and )?methods?|design|results)\b/i)));
  if (part >= 0) return first[part];

  // As one text, right above the keywords.
  const keywords = first.findIndex((i) => i.type !== "table" && /^key\s?words?\b/i.test(i.text.trim()));
  let found: RawItem | undefined;
  let words = 0;
  for (let i = keywords - 1; i >= 0; i--) {
    const item = first[i];
    if (item.type !== "paragraph") break;
    const count = item.text.trim().split(/\s+/).length;
    if (count < 15 || /©|@|https?:|\b(?:University|Department|Hospital|Correspondence)\b.*,/.test(item.text.slice(0, 200))) break;
    found = item;
    words += count;
  }
  if (words >= 80) return found;

  // In a PDF, the one long text between the authors and the introduction.
  const start = first.findIndex((i) => i.type === "heading" && INTRODUCTION.test(i.text.trim()));
  const long = first.slice(0, Math.max(0, start)).filter((i) => i.type === "paragraph" && i.text.split(/\s+/).length >= 90 && /[.!?]$/.test(i.text.trim()) && !/©|@/.test(i.text));
  return long.length === 1 && first[0].page !== undefined ? long[0] : undefined;
}

function citesOthers(text: string): boolean {
  return /\[\d{1,3}(?:\s?[-–,]\s?\d{1,3})*\]/.test(text) || citations(text).length >= 2;
}

function page(item: RawItem): { page?: number } {
  return item.page === undefined ? {} : { page: item.page };
}
