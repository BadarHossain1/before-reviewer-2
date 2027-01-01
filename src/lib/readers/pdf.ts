import { buildPaper, type Paper } from "@/lib/paper";
import { ReadError } from "./errors";
import { layoutPages, type PdfPage, type Piece } from "./pdf-layout";

type PdfJs = typeof import("pdfjs-dist/legacy/build/pdf.mjs");
type Page = Awaited<ReturnType<Awaited<ReturnType<PdfJs["getDocument"]>["promise"]>["getPage"]>>;

/** Read a PDF. Pictures, and text inside pictures, are left out. */
export async function readPdf(data: ArrayBuffer): Promise<Paper> {
  if (data.byteLength === 0) throw new ReadError("empty");
  const pdfjs = await load();
  // pdf.js takes the data away from us, so it gets a copy. It may not fetch anything or run any code from the file.
  const task = pdfjs.getDocument({
    data: new Uint8Array(data.slice(0)), verbosity: 0,
    useWorkerFetch: false, useSystemFonts: false, disableFontFace: true, enableXfa: false, stopAtErrors: false,
  });
  try {
    const file = await task.promise;
    const pages = await Promise.all(Array.from({ length: file.numPages }, async (_, i) => {
      const page = await file.getPage(i + 1);
      return { layout: await piecesOn(page, pdfjs), notes: await notesOn(page) };
    }));
    const letters = pages.flatMap((p) => p.layout.pieces).reduce((n, p) => n + (p.text.match(/\p{L}/gu)?.length ?? 0), 0);
    if (letters < 100) throw new ReadError("scanned");
    return buildPaper("pdf", layoutPages(pages.map((p) => p.layout)), {
      leftovers: { comments: pages.reduce((n, p) => n + p.notes, 0), trackedChanges: 0 },
      notices: ["Word gives a better check."],
    });
  } catch (e) {
    if (e instanceof ReadError) throw e;
    throw new ReadError((e as Error)?.name === "PasswordException" ? "password" : "damaged", e);
  } finally {
    await task.destroy();
  }
}

async function load(): Promise<PdfJs> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  // The worker file comes from our own site, never from another one. In tests there are no workers.
  if (typeof Worker !== "undefined") {
    pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.min.mjs", import.meta.url).toString();
  }
  return pdfjs;
}

async function piecesOn(page: Page, { Util }: PdfJs): Promise<PdfPage> {
  const view = page.getViewport({ scale: 1 });
  const { items } = await page.getTextContent();
  const turned: { item: { str: string; width: number; fontName: string }; m: number[]; turn: number }[] = [];
  for (const item of items) {
    if (!("str" in item) || !item.str.trim()) continue;
    const m: number[] = Util.transform(view.transform, item.transform);
    turned.push({ item, m, turn: Math.round(Math.atan2(m[1], m[0]) / (Math.PI / 2)) & 3 });
  }
  // Wide tables are often printed sideways. Turn the page the way most of its text runs, and drop the rest.
  const letters = [0, 0, 0, 0];
  for (const t of turned) letters[t.turn] += t.item.str.length;
  const main = letters.indexOf(Math.max(...letters));
  const pieces = turned.filter((t) => t.turn === main).map(({ item, m }): Piece => {
    const [x, y] = [[m[4], m[5]], [m[5], view.width - m[4]], [view.width - m[4], view.height - m[5]], [view.height - m[5], m[4]]][main];
    const sideways = main % 2 === 1;
    return {
      text: item.str, x, y: (sideways ? view.width : view.height) - y,
      size: Math.hypot(m[2], m[3]), width: item.width, font: item.fontName,
    };
  });
  const sideways = main % 2 === 1;
  return { width: sideways ? view.height : view.width, height: sideways ? view.width : view.height, pieces };
}

/** Sticky notes and marked text with a comment, which reviewers would see. */
async function notesOn(page: Page): Promise<number> {
  const notes = await page.getAnnotations().catch(() => []);
  return notes.filter((n) => /^(?:Text|FreeText|Highlight|Underline|StrikeOut|Squiggly|Caret)$/.test(n.subtype) && n.contentsObj?.str?.trim()).length;
}
