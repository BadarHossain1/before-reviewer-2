// @vitest-environment jsdom
// Turns the "tune" papers into Word files, reads them back, and compares.
import { readdirSync, readFileSync } from "node:fs";
import { Paragraph } from "docx";
import { expect, test } from "vitest";
import { checkAbstractNumbers } from "@/lib/checks/abstract-numbers";
import { buildPaper, type RawItem } from "@/lib/paper";
import { readDocx } from "@/lib/readers/docx";
import { heading, makeDocx, table } from "../../tests/make-docx";

const DIR = "tests/papers/real/tune/";

test("a paper reads the same from Word as from its source", async () => {
  let same = 0, sameResults = 0, total = 0;
  for (const file of readdirSync(DIR).filter((f) => f.endsWith(".json"))) {
    const items: RawItem[] = JSON.parse(readFileSync(DIR + file, "utf8")).items;
    const clean = items.flatMap((i): RawItem[] =>
      i.type === "table"
        ? (Math.max(0, ...i.rows.map((r) => r.length)) > 1 ? [{ ...i, rows: pad(i.rows) }] : [])
        : [{ type: i.type === "footnote" ? "paragraph" : i.type, text: i.text }]);
    const source = buildPaper("docx", clean);
    const word = await readDocx(await makeDocx(clean.map((i) => (i.type === "table" ? table(i.rows) : i.type === "heading" ? heading(i.text) : new Paragraph(i.text)))));
    total++;
    const shape = (p: typeof source) => JSON.stringify([p.blocks.map((b) => [b.kind, b.part, b.text.replace(/\s+/g, " ")]), p.tables.map((t) => [t.label, t.rows])]);
    if (shape(source) === shape(word)) same++;
    else {
      const i = source.blocks.findIndex((b, k) => JSON.stringify([b.kind, b.text]) !== JSON.stringify([word.blocks[k]?.kind, word.blocks[k]?.text]));
      console.log(`${file} differs at ${i}: ${source.blocks[i]?.kind} "${source.blocks[i]?.text.slice(0, 70)}" / ${word.blocks[i]?.kind} "${word.blocks[i]?.text.slice(0, 70)}"`);
    }
    const messages = (p: typeof source) => checkAbstractNumbers(p).findings.map((f) => f.message).join();
    if (messages(source) === messages(word)) sameResults++;
  }
  console.log(`${total} papers: ${same} read exactly the same, ${sameResults} give the same results`);
  expect(sameResults).toBe(total);
}, 110_000);

function pad(rows: string[][]): string[][] {
  const width = Math.max(...rows.map((r) => r.length));
  return rows.map((r) => Array.from({ length: width }, (_, i) => r[i] ?? ""));
}
