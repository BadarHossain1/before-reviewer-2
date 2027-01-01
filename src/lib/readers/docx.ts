import JSZip from "jszip";
import mammoth from "mammoth/mammoth.browser.js";
import { buildPaper, type Paper, type RawItem } from "@/lib/paper";
import { ReadError } from "./errors";

/** Read a Word file. Tracked changes are read as if accepted. Headers, footers and pictures are left out. */
export async function readDocx(data: ArrayBuffer): Promise<Paper> {
  if (data.byteLength === 0) throw new ReadError("empty");
  if (isOldOffice(data)) throw new ReadError(holds(data, "EncryptedPackage") ? "password" : "old-word");

  const zip = await JSZip.loadAsync(data).catch((e) => { throw new ReadError("damaged", e); });
  const main = zip.file(/^word\/document\d*\.xml$/)[0];
  if (!main) throw new ReadError("wrong-type");

  let html: string, xml: string, comments: string, notes: string;
  try {
    [html, xml, comments, notes] = await Promise.all([
      mammoth.convertToHtml({ arrayBuffer: data }, { convertImage: NO_PICTURES }).then((r) => r.value),
      main.async("string"),
      zip.file("word/comments.xml")?.async("string") ?? "",
      zip.file("word/footnotes.xml")?.async("string") ?? "",
    ]);
  } catch (e) {
    throw new ReadError("damaged", e);
  }

  // This page is never shown. It is only a way to walk through the text, and nothing in it can run.
  const items = itemsIn(new DOMParser().parseFromString(html, "text/html").body);
  if (items.length === 0) throw new ReadError("empty");

  return buildPaper("docx", items, {
    leftovers: {
      comments: count(comments, /<w:comment\s/g),
      // Not "<w:ins .../>", which only marks a new line.
      trackedChanges: count(xml + notes, /<w:(?:ins|del)\s[^>]*[^/]>/g),
    },
    notices: /<m:oMath[\s>]|ProgID="Equation\./.test(xml) ? ["Equations are not checked."] : [],
  });
}

const NO_PICTURES = mammoth.images.imgElement(async () => ({ src: "" }));
const count = (text: string, what: RegExp) => text.match(what)?.length ?? 0;

/** Old .doc files and locked .docx files share the same start. */
function isOldOffice(data: ArrayBuffer): boolean {
  const start = new Uint8Array(data, 0, Math.min(4, data.byteLength));
  return [0xd0, 0xcf, 0x11, 0xe0].every((b, i) => start[i] === b);
}

/** Is this name inside an old Office file? Names there use two bytes for each letter. */
function holds(data: ArrayBuffer, name: string): boolean {
  return new TextDecoder("latin1").decode(data).includes([...name].join("\0"));
}

function itemsIn(parent: Element): RawItem[] {
  return [...parent.children].flatMap((el): RawItem[] => {
    const tag = el.tagName.toLowerCase();
    if (/^h[1-6]$/.test(tag)) return line("heading", textOf(el));
    if (tag === "p") return line(looksLikeHeading(el) ? "heading" : "paragraph", textOf(el));
    if (tag === "li") return fromListItem(el);
    if (tag === "table") {
      const rows = gridOf(el as HTMLTableElement);
      // A table with one column is only a frame around text.
      if (rows.every((r) => r.length <= 1)) return [...(el as HTMLTableElement).rows].flatMap((r) => [...r.cells].flatMap(itemsIn));
      return [{ type: "table", rows }];
    }
    return itemsIn(el);
  });
}

function line(type: "heading" | "paragraph" | "footnote", text: string): RawItem[] {
  return text ? [{ type, text }] : [];
}

function fromListItem(li: Element): RawItem[] {
  if (/^(?:foot|end)note-/.test(li.id)) return line("footnote", textOf(li));
  const own = li.cloneNode(true) as Element;
  own.querySelectorAll("ul, ol, table").forEach((inner) => inner.remove());
  const inner = [...li.children].filter((c) => /^(?:ul|ol|table)$/i.test(c.tagName));
  return [...line("paragraph", textOf(own)), ...inner.flatMap((c) => itemsIn(wrap(c)))];
}

function wrap(el: Element): Element {
  const box = el.ownerDocument.createElement("div");
  box.append(el.cloneNode(true));
  return box;
}

/** Many authors make a heading by hand: a short line, all in bold. */
function looksLikeHeading(p: Element): boolean {
  const text = textOf(p);
  const inBold = [...p.querySelectorAll("strong")].filter((s) => !s.parentElement?.closest("strong")).map((s) => s.textContent).join("");
  return text !== "" && inBold.replace(/\s/g, "") === p.textContent!.replace(/\s/g, "")
    && text.split(" ").length <= 12 && !/[.,;]$/.test(text) && !/^(?:fig|table)/i.test(text);
}

/** Rows with every cell in its own column, even when some cells are joined. */
function gridOf(table: HTMLTableElement): string[][] {
  const grid: string[][] = [];
  [...table.rows].forEach((row, r) => {
    grid[r] ??= [];
    let column = 0;
    for (const cell of row.cells) {
      while (grid[r][column] !== undefined) column++;
      for (let down = 0; down < Math.min(cell.rowSpan, table.rows.length - r); down++) {
        for (let across = 0; across < cell.colSpan; across++) {
          (grid[r + down] ??= [])[column + across] = down + across === 0 ? textOf(cell) : "";
        }
      }
    }
  });
  const width = Math.max(0, ...grid.map((r) => r.length));
  return grid.map((r) => Array.from({ length: width }, (_, i) => r[i] ?? ""));
}

const BLOCK = /^(?:p|li|br|tr|td|th|table|h[1-6])$/i;

function textOf(el: Element): string {
  let out = "";
  const walk = (node: Node) => {
    if (node.nodeType === node.TEXT_NODE) out += node.textContent;
    if (node.nodeType !== node.ELEMENT_NODE) return;
    const e = node as Element;
    if (/^#(?:foot|end)note-/.test(e.getAttribute("href") ?? "")) return;
    if (e.tagName === "SUP" && !e.querySelector("a[href^='#footnote-'], a[href^='#endnote-']")) out += asRaised(out, e.textContent ?? "");
    else e.childNodes.forEach(walk);
    if (BLOCK.test(e.tagName)) out += " ";
  };
  walk(el);
  return out.replace(/\s+/g, " ").trim();
}

/** Raised digits are a power after a digit or a unit ("5 m^2"). Anywhere else they are a reference ("known [12]"). */
function asRaised(before: string, raised: string): string {
  if (!/^[\d\s,;\u2010-\u2015-]*\d[\d\s,;\u2010-\u2015-]*$/.test(raised) && !/^\s*\u2212\d\s*$/.test(raised)) return raised;
  const canHavePower = /(?:\d|(?<!\p{L})(?:k?m|cm|mm|R|r|I|χ|η|s|h)|\))$/u.test(before);
  return canHavePower && /^\s*[\u2010-\u2015\u2212-]?\d\s*$/.test(raised) ? `^${raised.trim()}` : ` [${raised.trim()}]`;
}
