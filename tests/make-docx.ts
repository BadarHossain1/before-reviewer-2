// Makes small Word files for tests.
import { Document, FootnoteReferenceRun, HeadingLevel, Packer, Paragraph, Table, TableCell, TableRow, TextRun, type FileChild, type IPropertiesOptions } from "docx";
import JSZip from "jszip";

export const heading = (text: string) => new Paragraph({ text, heading: HeadingLevel.HEADING_1 });
export const para = (...parts: (string | TextRun | FootnoteReferenceRun)[]) =>
  new Paragraph({ children: parts.map((p) => (typeof p === "string" ? new TextRun(p) : p)) });
export const bold = (text: string) => new TextRun({ text, bold: true });
export const raised = (text: string) => new TextRun({ text, superScript: true });
export const lowered = (text: string) => new TextRun({ text, subScript: true });
export const footnote = (n: number) => new FootnoteReferenceRun(n);
export const table = (rows: string[][]) =>
  new Table({ rows: rows.map((r) => new TableRow({ children: r.map((text) => new TableCell({ children: [new Paragraph(text)] })) })) });

export async function makeDocx(children: FileChild[], options: Partial<IPropertiesOptions> = {}): Promise<ArrayBuffer> {
  return Packer.toArrayBuffer(new Document({ ...options, sections: [{ children }] }));
}

/** For things the docx package cannot write: put this XML in the page as it is. */
export async function makeDocxFromXml(body: string): Promise<ArrayBuffer> {
  const zip = await JSZip.loadAsync(await makeDocx([para("PLACE")]));
  const xml = await zip.file("word/document.xml")!.async("string");
  zip.file("word/document.xml", xml.replace(/<w:p>(?:(?!<\/w:p>)[\s\S])*PLACE[\s\S]*?<\/w:p>/, () => body));
  return zip.generateAsync({ type: "arraybuffer" });
}
