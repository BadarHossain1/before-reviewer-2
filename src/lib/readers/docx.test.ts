// @vitest-environment jsdom
import { Table, TableCell, TableRow, Paragraph } from "docx";
import JSZip from "jszip";
import { describe, expect, test } from "vitest";
import { bold, footnote, heading, lowered, makeDocx, makeDocxFromXml, para, raised, table } from "../../../tests/make-docx";
import { readDocx } from "./docx";
import { ReadError } from "./errors";

const read = async (...args: Parameters<typeof makeDocx>) => readDocx(await makeDocx(...args));
const texts = async (...args: Parameters<typeof makeDocx>) => (await read(...args)).blocks.map((b) => b.text);

describe("text", () => {
  test("headings, paragraphs and their parts", async () => {
    const paper = await read([heading("Abstract"), para("We saw 84.2%."), heading("Introduction"), para("Farms matter.")]);
    expect(paper.source).toBe("docx");
    expect(paper.blocks.map((b) => [b.kind, b.part, b.text])).toEqual([
      ["heading", "abstract", "Abstract"], ["paragraph", "abstract", "We saw 84.2%."],
      ["heading", "body", "Introduction"], ["paragraph", "body", "Farms matter."],
    ]);
  });
  test("a short bold line is a heading, but a bold caption or sentence is not", async () => {
    const paper = await read([para(bold("2. Methods")), para(bold("Table 1")), para(bold("We did this.")), para(bold("Aim: "), "to test.")]);
    expect(paper.blocks.map((b) => b.kind)).toEqual(["heading", "caption", "paragraph", "paragraph"]);
  });
  test("raised and lowered text", async () => {
    expect(await texts([
      para("It was 84.2", raised("3,4"), " in H", lowered("2"), "O."), para("An area of 5 m", raised("2"), "."),
      para("It was known", raised("12"), raised("–14"), "."), para("The 1", raised("st"), " day."),
    ])).toEqual(["It was 84.2 [3,4] in H2O.", "An area of 5 m^2.", "It was known [12–14].", "The 1st day."]);
  });
  test("lists become paragraphs", async () => {
    expect(await texts([new Paragraph({ text: "one", bullet: { level: 0 } }), new Paragraph({ text: "two", bullet: { level: 1 } }), new Paragraph({ text: "three", bullet: { level: 0 } })]))
      .toEqual(["one", "two", "three"]);
  });
  test("a footnote is read, and its mark does not look like a reference", async () => {
    const paper = await read([para("We saw farms", footnote(1), "."), heading("References"), para("Smith 2020.")], { footnotes: { 1: { children: [new Paragraph("There were 77.")] } } });
    expect(paper.blocks.map((b) => [b.kind, b.part, b.text])).toEqual([
      ["paragraph", "body", "We saw farms."], ["heading", "references", "References"],
      ["paragraph", "references", "Smith 2020."], ["footnote", "body", "There were 77."],
    ]);
  });
  test("a text box is read", async () => {
    const paper = await readDocx(await makeDocxFromXml(
      `<w:p><w:r><w:pict><v:shape xmlns:v="urn:schemas-microsoft-com:vml"><v:textbox><w:txbxContent><w:p><w:r><w:t>In a box</w:t></w:r></w:p></w:txbxContent></v:textbox></v:shape></w:pict></w:r></w:p>`,
    ));
    expect(paper.blocks.map((b) => b.text)).toEqual(["In a box"]);
  });
});

describe("tables", () => {
  test("every cell is in its place", async () => {
    const rows = [["Model", "Accuracy"], ["Ours", "82.4"]];
    expect((await read([para("Table 2. Scores"), table(rows)])).tables).toMatchObject([{ label: "Table 2", rows }]);
  });
  test("joined cells keep the columns in line", async () => {
    const cell = (text: string, o = {}) => new TableCell({ children: [new Paragraph(text)], ...o });
    const t = new Table({ rows: [
      new TableRow({ children: [cell("Group", { rowSpan: 2 }), cell("Score", { columnSpan: 2 })] }),
      new TableRow({ children: [cell("Mean"), cell("SD")] }),
      new TableRow({ children: [cell("A"), cell("5.1"), cell("0.3")] }),
    ] });
    expect((await read([t])).tables[0].rows).toEqual([["Group", "Score", ""], ["", "Mean", "SD"], ["A", "5.1", "0.3"]]);
  });
  test("a table with one column is only a frame around text", async () => {
    const paper = await read([table([["Abstract"], ["We saw 84.2%."]])]);
    expect(paper.tables).toEqual([]);
    expect(paper.blocks.map((b) => [b.part, b.text])).toEqual([["abstract", "Abstract"], ["abstract", "We saw 84.2%."]]);
  });
});

describe("leftovers and notices", () => {
  test("comments are counted", async () => {
    const note = (id: number) => ({ id, author: "A", date: new Date(0), children: [new Paragraph("Check this")] });
    expect((await read([para("Text.")], { comments: { children: [note(0), note(1)] } })).leftovers.comments).toBe(2);
  });
  test("tracked changes are counted, and read as if accepted", async () => {
    const who = `w:author="A" w:date="2026-01-01T00:00:00Z"`;
    const paper = await readDocx(await makeDocxFromXml(
      `<w:p><w:pPr><w:rPr><w:ins w:id="1" ${who}/></w:rPr></w:pPr><w:r><w:t xml:space="preserve">We saw </w:t></w:r><w:del w:id="2" ${who}><w:r><w:delText>41</w:delText></w:r></w:del><w:ins w:id="3" ${who}><w:r><w:t>42</w:t></w:r></w:ins></w:p>`,
    ));
    expect(paper.blocks.map((b) => b.text)).toEqual(["We saw 42"]);
    expect(paper.leftovers).toEqual({ comments: 0, trackedChanges: 2 });
  });
  test("a clean paper has none", async () => {
    const paper = await read([para("Text.")]);
    expect([paper.leftovers, paper.notices]).toEqual([{ comments: 0, trackedChanges: 0 }, []]);
  });
  test("equations give a notice", async () => {
    const paper = await readDocx(await makeDocxFromXml(
      `<w:p><w:r><w:t>Here </w:t></w:r><m:oMath xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math"><m:r><m:t>x=5</m:t></m:r></m:oMath></w:p>`,
    ));
    expect(paper.notices).toEqual(["Equations are not checked."]);
  });
});

describe("files we cannot read", () => {
  const problem = (data: ArrayBuffer) => readDocx(data).then(() => "read", (e) => (e instanceof ReadError ? e.code : `other: ${e}`));
  const bytes = (...b: number[]) => new Uint8Array(b).buffer;
  /** Old Office files and locked ones start the same way. Inside, names are stored as two-byte letters. */
  const oldOffice = (name: string) => bytes(0xd0, 0xcf, 0x11, 0xe0, ...Array(600).fill(0), ...[...name].flatMap((c) => [c.charCodeAt(0), 0]));
  const zipOf = async (name: string) => new JSZip().file(name, "<x/>").generateAsync({ type: "arraybuffer" });

  test("damaged", async () => {
    expect(await problem(bytes(1, 2, 3, 4, 5))).toBe("damaged");
    expect(await problem((await makeDocx([para("Text.")])).slice(0, 2000))).toBe("damaged");
    expect(await problem(await makeDocxFromXml("<w:p><broken"))).toBe("damaged");
  });
  test("locked with a password", async () => expect(await problem(oldOffice("EncryptedPackage"))).toBe("password"));
  test("the old .doc kind", async () => expect(await problem(oldOffice("WordDocument"))).toBe("old-word"));
  test("another kind of file, such as Excel", async () => expect(await problem(await zipOf("xl/workbook.xml"))).toBe("wrong-type"));
  test("nothing inside", async () => {
    expect(await problem(await makeDocx([para("")]))).toBe("empty");
    expect(await problem(bytes())).toBe("empty");
  });
  test("each problem has a message that says what to do", () => {
    expect(new ReadError("password").message).toBe("This file is locked with a password. Save a copy without the password, then try again.");
  });
});
