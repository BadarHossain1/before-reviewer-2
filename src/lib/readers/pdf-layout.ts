import type { RawItem } from "@/lib/paper";
import { asRaised } from "./raised";

/** One piece of text on a page. `x` is its left edge and `y` its baseline, counted up from the bottom. */
export interface Piece { text: string; x: number; y: number; size: number; width: number; font: string }
/** A page with a sideways table gives two of these, with the same `number`. */
export interface PdfPage { width: number; height: number; pieces: Piece[]; number?: number }

/** Pieces on one line with no wide gap between them: a line of a column, or one table cell. */
interface Run { text: string; x: number; end: number; y: number; size: number; font: string; page: number }
/** Runs beside each other in one column. */
type Row = Run[];

/** A PDF only says where each piece of text is. This puts lines, columns, paragraphs and tables back together. */
export function layoutPages(pages: PdfPage[]): RawItem[] {
  const clean = withoutLineNumbers(withoutRepeats(pages.map((p, i) => runsOn(p, p.number ?? i + 1)), pages));
  const body = bodyStyle(clean.flat());
  const rows = clean.flatMap((runs) => inReadingOrder(runs, body.size));
  return join(rows, body);
}

// ---------- Lines ----------

function runsOn(page: PdfPage, number: number): Run[] {
  const pieces = page.pieces.filter((p) => /[^\s.·_\u2010-\u2015\u2026-]/.test(p.text) || (p.text.trim() && p.text.trim().length < 4)).filter((p) => p.size > 0);
  const lines: { y: number; size: number; pieces: Piece[] }[] = [];
  // Large text first, so that small raised numbers join the line they belong to.
  for (const p of [...pieces].sort((a, b) => b.size - a.size || b.y - a.y || a.x - b.x)) {
    const line = lines.find((l) => belongs(p, l));
    if (line) line.pieces.push(p);
    else lines.push({ y: p.y, size: p.size, pieces: [p] });
  }
  return lines.sort((a, b) => b.y - a.y).flatMap((l) => runsIn(l, number));
}

function belongs(p: Piece, line: { y: number; size: number; pieces: Piece[] }): boolean {
  const up = p.y - line.y;
  if (Math.abs(up) <= line.size * 0.15) return true;
  // Raised or lowered text is smaller, and right beside other text of the line.
  return p.size < line.size * 0.85 && up > -line.size * 0.35 && up < line.size * 0.65
    && line.pieces.some((o) => o.size > p.size && p.x >= o.x - line.size * 0.5 && p.x <= o.x + o.width + line.size);
}

function runsIn(line: { y: number; size: number; pieces: Piece[] }, page: number): Run[] {
  const runs: Run[] = [];
  const letters = new Map<Run, Map<string, number>>();
  let run: Run | undefined;
  for (const p of [...line.pieces].sort((a, b) => a.x - b.x)) {
    const gap = run ? p.x - run.end : 0;
    if (!run || gap > line.size * WIDE_GAP) {
      run = { text: "", x: p.x, end: p.x, y: line.y, size: p.size, font: p.font, page };
      runs.push(run);
      letters.set(run, new Map());
    }
    const space = run.text && gap > line.size * 0.15 ? " " : "";
    const isRaised = run.text !== "" && p.size < line.size * 0.85 && p.y - line.y > line.size * 0.15;
    run.text += isRaised ? asRaised(run.text, p.text) : space + p.text;
    run.end = Math.max(run.end, p.x + p.width);
    const style = `${p.font}|${p.size}`;
    letters.get(run)!.set(style, (letters.get(run)!.get(style) ?? 0) + p.text.trim().length);
  }
  return runs.map((r) => {
    const [style] = [...letters.get(r)!].sort((a, b) => b[1] - a[1])[0];
    const cut = style.lastIndexOf("|");
    return { ...r, text: tidy(r.text), font: style.slice(0, cut), size: Number(style.slice(cut + 1)) };
  });
}

/** In widths of a letter. Words in one line are closer than this, table cells are not. */
const WIDE_GAP = 1.1;

/** Some journals print "A B S T R A C T". */
const WIDE_WORD = /^(?:\p{Lu} ){3,}\p{Lu}$/u;
 
const tidy = (text: string) => text.replace(/[\u0000-\u001f\ufffd]+|\s+/g, " ").replace(/ +/g, " ").trim().replace(WIDE_WORD, (w) => w.replaceAll(" ", "")).replace(/(?<=\d)\] ?\[(?=[,;\u2010-\u2015-])/g, "").trim();

// ---------- Things that are not part of the paper ----------

const pattern = (text: string) => text.replace(/\d+/g, "#").replace(/\s+/g, " ").toLowerCase();

/** Page headers, page footers and page numbers: the same line near the edge of several pages. */
function withoutRepeats(pages: Run[][], sizes: PdfPage[]): Run[][] {
  const atEdge = (r: Run) => {
    const { height } = sizes.find((p, i) => (p.number ?? i + 1) === r.page)!;
    return r.y > height * 0.88 || r.y < height * 0.1;
  };
  const seen = new Map<string, Set<number>>();
  for (const r of pages.flat()) {
    if (!atEdge(r)) continue;
    const key = pattern(r.text);
    seen.set(key, (seen.get(key) ?? new Set()).add(r.page));
  }
  return pages.map((runs) => runs.filter((r) => {
    // "Table 2" at the top of a page looks like "Table 3" at the top of the next one, but it is a caption.
    if (!atEdge(r) || CAPTION.test(r.text)) return true;
    const count = seen.get(pattern(r.text))!.size;
    return !(count >= 3 || (count === 2 && pages.length <= 4));
  }));
}

/** Papers sent to a journal often have a number beside every line. */
function withoutLineNumbers(pages: Run[][]): Run[][] {
  return pages.map((runs) => {
    const numbers = runs.filter((r) => /^\d{1,4}$/.test(r.text)).sort((a, b) => b.y - a.y);
    const columns = new Map<number, Run[]>();
    for (const n of numbers) {
      const key = [...columns.keys()].find((k) => Math.abs(k - n.end) < 3) ?? n.end;
      columns.set(key, [...(columns.get(key) ?? []), n]);
    }
    const drop = new Set<Run>();
    for (const column of columns.values()) {
      const steps = column.slice(1).map((n, i) => Number(n.text) - Number(column[i].text));
      const step = steps[0];
      if (column.length >= 8 && (step === 1 || step === 5) && steps.filter((s) => s === step).length >= steps.length * 0.9) column.forEach((n) => drop.add(n));
    }
    return runs.filter((r) => !drop.has(r));
  });
}

// ---------- Columns ----------

interface Style { font: string; size: number }

function bodyStyle(runs: Run[]): Style {
  const letters = new Map<string, number>();
  for (const r of runs) {
    const key = `${r.font}|${Math.round(r.size * 2) / 2}`;
    letters.set(key, (letters.get(key) ?? 0) + r.text.length);
  }
  const [key] = [...letters].sort((a, b) => b[1] - a[1])[0] ?? ["|10"];
  const cut = key.lastIndexOf("|");
  return { font: key.slice(0, cut), size: Number(key.slice(cut + 1)) };
}

/** Rows of a page in the order a person reads them. */
function inReadingOrder(runs: Run[], size: number): Row[] {
  if (runs.length === 0) return [];
  const all = rowsOf(runs);
  const gutter = findGutter(runs);
  if (gutter === undefined) return all;

  const out: Row[] = [];
  let left: Run[] = [], right: Run[] = [];
  const flush = () => {
    out.push(...rowsOf(left), ...rowsOf(right));
    left = [];
    right = [];
  };
  const wide = wideTables(all, gutter, size);
  for (const row of all) {
    const crosses = row.some((r) => r.x < gutter - 2 && r.end > gutter + 2);
    if (crosses || wide.has(row)) {
      flush();
      out.push(row);
    } else {
      left.push(...row.filter((r) => r.x < gutter));
      right.push(...row.filter((r) => r.x >= gutter));
    }
  }
  flush();
  return out;
}

function rowsOf(runs: Run[]): Row[] {
  const rows: Row[] = [];
  for (const r of [...runs].sort((a, b) => b.y - a.y)) {
    const last = rows.at(-1);
    if (last && Math.abs(last[0].y - r.y) <= Math.min(last[0].size, r.size) * 0.3) last.push(r);
    else rows.push([r]);
  }
  return rows.map((row) => row.sort((a, b) => a.x - b.x));
}

/** The empty strip between two columns: a place that many lines stop before, many start after, and few cross. */
function findGutter(runs: Run[]): number | undefined {
  const from = Math.min(...runs.map((r) => r.x));
  const to = Math.max(...runs.map((r) => r.end));
  const width = to - from;
  let best: { x: number; score: number } | undefined;
  for (let x = from + width * 0.25; x <= from + width * 0.75; x += 2) {
    let crossing = 0, before = 0, after = 0;
    for (const r of runs) {
      const length = r.end - r.x;
      if (r.x < x && r.end > x) crossing += length;
      // Only long lines count. Table cells are short, and would look like columns.
      else if (length > width * 0.22) {
        if (r.end <= x) before += length;
        else after += length;
      }
    }
    const score = Math.min(before, after) - crossing;
    if (before > width * 1.5 && after > width * 1.5 && score > 0 && (!best || score > best.score)) best = { x, score };
  }
  if (!best) return undefined;
  // Move to where the lines after the strip start.
  const starts = runs.filter((r) => r.x >= best.x).map((r) => r.x).sort((a, b) => a - b);
  return (starts[Math.floor(starts.length * 0.05)] ?? best.x) - 1;
}

/** Rows of a table that goes over both columns: several short cells on each line, and no line of normal text. */
function wideTables(rows: Row[], gutter: number, size: number): Set<Row> {
  const long = (row: Row) => {
    const ends = row.map((r) => r.end - r.x);
    return Math.max(...ends);
  };
  const columnWidth = Math.max(...rows.flat().filter((r) => r.end <= gutter || r.x >= gutter).map((r) => r.end - r.x), 1);
  const looksWide = (row: Row) =>
    row.length >= 3 && row.some((r) => r.x < gutter) && row.some((r) => r.x >= gutter) && long(row) < columnWidth * 0.75;
  const out = new Set<Row>();
  let group: Row[] = [];
  const close = () => {
    if (group.filter(looksWide).length >= 3) group.forEach((r) => out.add(r));
    group = [];
  };
  for (const row of rows) {
    const near = group.length === 0 || group.at(-1)![0].y - row[0].y < size * 3.5;
    if (!near) close();
    if (looksWide(row) || (group.length > 0 && long(row) < columnWidth * 0.75)) group.push(row);
    else close();
  }
  close();
  return out;
}

// ---------- Paragraphs, headings and tables ----------

const KNOWN_HEADING =
  /^(?:(?:\d+|[IVX]+)[.)]?\s+)?(?:abstract|summary|introduction|background|(?:materials? and )?methods?|methodology|results?(?: and discussion)?|discussion|conclusions?|references|bibliography|acknowledge?ments?|appendix(?: [A-Z])?|funding)\s*:?$/i;
const CAPTION = /^(?:fig(?:ure)?\.?|table)\s*(?:[A-Z]?\.?\d+|[IVXLC]+)\b/i;
const LIST_MARK = /^(?:\[\d{1,3}\]|\(?\d{1,3}[.)]|[•▪–·-])$/;
const LIST_START = /^(?:\[\d{1,3}\]|\d{1,3}\.)\s?\p{L}/u;

function join(rows: Row[], body: Style): RawItem[] {
  const out: RawItem[] = [];
  const tables = findTables(rows);
  const columnEnds = lineEnds(rows, body);
  let text = "";
  let open: { type: "heading" | "paragraph"; last: Run; first: Run; page: number } | undefined;
  const close = () => {
    if (open && text.trim()) out.push({ type: open.type, text: text.trim(), page: open.page });
    open = undefined;
    text = "";
  };
  const words = wordsWithHyphen(rows);
  const inBlock = blocksOfText(rows);

  for (let i = 0; i < rows.length; i++) {
    const table = tables.get(i);
    if (table) {
      close();
      out.push({ type: "table", rows: table.grid, page: rows[i][0].page });
      i = table.last;
      continue;
    }
    const line = asLine(rows[i]);
    const type = isHeading(line, body, inBlock[i]) ? "heading" : "paragraph";
    if (!open || startsNew(line, type, open, columnEnds)) {
      close();
      open = { type, last: line, first: line, page: line.page };
      text = line.text;
    } else {
      text = addLine(text, line.text, words);
      open.last = line;
    }
  }
  close();
  return out;
}

/** One line of text, even if it has wide gaps in it. */
function asLine(row: Row): Run {
  const longest = row.reduce((a, b) => (b.text.length > a.text.length ? b : a));
  return { ...longest, text: row.map((r) => r.text).join(" "), x: row[0].x, end: row.at(-1)!.end };
}

/** For each row, how many rows in the same letters stand right above and below it, itself included. */
function blocksOfText(rows: Row[]): number[] {
  const out: number[] = [];
  let start = 0;
  rows.forEach((row, i) => {
    const [a, b] = [asLine(row), rows[i + 1] && asLine(rows[i + 1])];
    const goesOn = b && b.page === a.page && b.font === a.font && Math.abs(a.size - b.size) < 0.3 && a.y - b.y > 0 && a.y - b.y < a.size * 1.9;
    if (goesOn) return;
    for (let k = start; k <= i; k++) out[k] = i - start + 1;
    start = i + 1;
  });
  return out;
}

function isHeading(line: Run, body: Style, linesTogether: number): boolean {
  if (KNOWN_HEADING.test(line.text)) return true;
  if (linesTogether > (line.size >= body.size * 1.15 ? 5 : 3)) return false;
  if (!/\p{L}{2}/u.test(line.text) || CAPTION.test(line.text) || /[.,;:]$/.test(line.text) || line.text.split(" ").length > 20) return false;
  if (line.size >= body.size * 1.15) return true;
  return line.font !== body.font && line.size >= body.size * 0.97 && /^(?:\d|[IVX]+\.|\p{Lu})/u.test(line.text);
}

/** How far to the right the lines of each column go, by page and left edge. */
function lineEnds(rows: Row[], body: Style): (line: Run) => number {
  const ends = new Map<string, number[]>();
  const key = (r: Run) => `${r.page}|${Math.round(r.x / 25)}`;
  for (const row of rows) {
    const line = asLine(row);
    if (Math.abs(line.size - body.size) < 1.5) ends.set(key(line), [...(ends.get(key(line)) ?? []), line.end]);
  }
  for (const list of ends.values()) list.sort((a, b) => a - b);
  return (line) => {
    const list = ends.get(key(line));
    return list ? list[Math.floor(list.length * 0.8)] : line.end;
  };
}

function startsNew(
  line: Run, type: "heading" | "paragraph", open: { type: string; last: Run; first: Run }, endOf: (line: Run) => number,
): boolean {
  const { last, first } = open;
  const { size } = line;
  if (type !== open.type || Math.abs(line.size - last.size) > size * 0.12) return true;
  if (/^(?:[Ff]ig(?:ure)?\.?|FIG(?:URE)?\.?|[Tt]able|TABLE)\s*\S+?(?:[.:|]|\s+\p{Lu})/u.test(line.text) && CAPTION.test(line.text)) return true;
  const gap = last.y - line.y;
  const sameColumn = line.page === last.page && gap > 0;
  if (type === "heading") return !sameColumn || gap > size * 1.8 || line.font !== last.font || KNOWN_HEADING.test(line.text);
  const lastIsShort = last.end < endOf(last) - size * 2;
  const number = (r: Run) => Number(/^\[?(\d{1,3})[\].)]/.exec(r.text)?.[1]);
  if (number(line) === number(first) + 1) return true;
  if (LIST_START.test(line.text) && (lastIsShort || /[.\d)\]]$/.test(last.text)) && LIST_START.test(first.text)) return true;
  if (!sameColumn) return lastIsShort && /[.!?:)\]]$/.test(last.text);
  if (gap > size * 2.1) return true;
  const indent = line.x - last.x;
  if (indent > size * 0.7 && last !== first && /[.!?:)\]]$/.test(last.text)) return true;
  // A list with the next lines pushed in: a line that is back at the left starts a new entry.
  if (indent < -size * 0.7 && last !== first && Math.abs(line.x - first.x) < 2 && last.x > first.x + size * 0.7 && /^[\p{Lu}\d[(]/u.test(line.text)) return true;
  return lastIsShort && /[.!?:)\]]$/.test(last.text) && /^[\p{Lu}\d[(•]/u.test(line.text);
}

/** Words written with a hyphen in the middle of a line, such as "well-known". */
function wordsWithHyphen(rows: Row[]): Set<string> {
  const words = new Set<string>();
  for (const run of rows.flat()) for (const m of run.text.matchAll(/\p{L}+(?:-\p{L}+)+/gu)) words.add(m[0].toLowerCase());
  return words;
}

function addLine(text: string, next: string, withHyphen: Set<string>): string {
  const split = /(\p{L}+)([-\u2010\u00ad])$/u.exec(text);
  const start = /^\p{L}+/u.exec(next)?.[0];
  // Some journals print the first word of a line a second time, hidden at the end of the line above it.
  if (start && start.length > 1 && new RegExp(`(?:^|\\s)${start}$`, "u").test(text) && !/^(?:that|had)$/.test(start)) return text + next.slice(start.length);
  if (split && start) {
    const keep = /^\p{Lu}/u.test(start) || withHyphen.has(`${split[1]}-${start}`.toLowerCase());
    return (keep ? `${text.slice(0, -1)}-` : text.slice(0, -1)) + next;
  }
  // A range such as "12-" and "14", or a web address, goes on with no space.
  return /(?:\d[-\u2010-\u2015]|\/)$/.test(text) ? text + next : `${text} ${next}`;
}

/** Three or more rows below each other with cells in the same columns. The key is the first row's place. */
function findTables(rows: Row[]): Map<number, { last: number; grid: string[][] }> {
  const out = new Map<number, { last: number; grid: string[][] }>();
  const hasCells = (row: Row) => row.length >= 2 && !(row.length === 2 && LIST_MARK.test(row[0].text));
  for (let i = 0; i < rows.length; i++) {
    if (!hasCells(rows[i])) continue;
    let last = i;
    for (let j = i + 1; j < rows.length; j++) {
      const gap = rows[last][0].y - rows[j][0].y;
      const size = Math.max(rows[last][0].size, rows[j][0].size);
      if (rows[j][0].page !== rows[i][0].page || gap <= 0 || gap > size * 3.5 * (j - last)) break;
      if (hasCells(rows[j]) && fits(rows[j], rows.slice(i, last + 1).flat())) last = j;
      else if (j - last >= 3 || rows[j].some((r) => r.text.length > 60)) break;
    }
    const part = rows.slice(i, last + 1);
    if (part.filter(hasCells).length < 3) continue;
    out.set(i, { last, grid: gridOf(part) });
    i = last;
  }
  return out;
}

/** At least half of the cells stand below (or above) a cell seen before. */
function fits(row: Row, before: Run[]): boolean {
  return row.filter((r) => before.some((b) => r.x < b.end && b.x < r.end)).length >= row.length / 2;
}

/** Cells that stand below each other share a column. Empty cells stay empty. */
function gridOf(rows: Row[]): string[][] {
  const columns: { x: number; end: number }[] = [];
  // Short cells first: a long heading over several columns must not glue them together.
  const cells = rows.flat().sort((a, b) => a.end - a.x - (b.end - b.x));
  for (const c of cells) {
    const hits = columns.filter((k) => c.x < k.end && k.x < c.end);
    if (hits.length === 0) columns.push({ x: c.x, end: c.end });
    else if (hits.length === 1) {
      const [hit] = hits;
      hit.x = Math.min(hit.x, c.x);
      hit.end = Math.max(hit.end, c.end);
    }
  }
  columns.sort((a, b) => a.x - b.x);
  return rows.map((row) => {
    const out = columns.map(() => "");
    for (const c of row) {
      const at = Math.max(0, columns.findIndex((k) => c.x < k.end && k.x < c.end));
      out[at] = out[at] ? `${out[at]} ${c.text}` : c.text;
    }
    return out;
  });
}
