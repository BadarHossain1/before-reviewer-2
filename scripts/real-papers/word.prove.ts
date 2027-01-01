// @vitest-environment jsdom
// Reads the real Word papers from fetch-word.py and prints what was found in each.
import { readdirSync, readFileSync } from "node:fs";
import { test } from "vitest";
import { checkAbstractNumbers } from "@/lib/checks/abstract-numbers";
import { readDocx } from "@/lib/readers/docx";

const DIR = "tests/papers/real/word/";

test("real Word papers", async () => {
  console.log("file | ms | headings paragraphs captions footnotes tables | abstract words, reference lines | comments, changes, equations | number check");
  for (const file of readdirSync(DIR).filter((f) => f.endsWith(".docx"))) {
    const data = new Uint8Array(readFileSync(DIR + file)).buffer; // a copy, so it belongs to the test browser
    const t = performance.now();
    try {
      const paper = await readDocx(data);
      const ms = performance.now() - t;
      const n = (kind: string) => paper.blocks.filter((x) => x.kind === kind).length;
      const words = paper.blocks.filter((x) => x.part === "abstract").map((x) => x.text).join(" ").split(/\s+/).length - 1;
      const { findings, skipped } = checkAbstractNumbers(paper);
      console.log(`${file} | ${ms.toFixed(0)} | ${n("heading")} ${n("paragraph")} ${n("caption")} ${n("footnote")} ${paper.tables.length} | ${words}, ${paper.blocks.filter((x) => x.part === "references").length} | ${paper.leftovers.comments}, ${paper.leftovers.trackedChanges}, ${paper.notices.length} | ${skipped ?? findings.length}`);
      if (process.env.SHOW) findings.forEach((f) => console.log(`    ${f.message}`));
    } catch (e) {
      console.log(`${file} | could not read: ${e instanceof Error ? `${e.message} (${e.cause})` : e}`);
    }
  }
}, 100_000);
