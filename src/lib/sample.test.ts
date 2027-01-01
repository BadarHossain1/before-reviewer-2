// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { CHECKS, runChecks } from "@/lib/checks";
import { readDocx } from "@/lib/readers/docx";
import { SAMPLE_SLIPS } from "./site";

test("the sample paper has a slip for every check, and the number we promise is right", async () => {
  const report = runChecks(await readDocx(new Uint8Array(readFileSync("public/sample-paper.docx")).buffer));
  const found = report.results.filter((r) => r.findings.length > 0).map((r) => r.check);
  expect(report.results.flatMap((r) => r.findings.map((f) => `${f.level} ${f.check}: ${f.message}`))).toMatchInlineSnapshot(`
    [
      "check abstract-numbers: The abstract says 84.2%. We could not find it again. "3. Results" has 82.4%.",
      "fix percentages: 45 out of 120 is 37.5%, not 35.7%.",
      "check statistics: t(236) = 2.20 gives a p-value of about 0.029, but the text says p = 0.006.",
      "check figures-tables: Figure 2 is never mentioned in the text.",
      "fix figures-tables: Table 3 is mentioned, but this file has no caption for it.",
      "fix references: Reference 8 is cited, but the list ends at 6.",
      "check references: Reference 6 is in the list but never cited.",
      "fix broken-links: A link in the text is broken: "Error! Reference source not found".",
      "check chatbot-text: This looks like text left over from a chatbot: "Certainly! Here is".",
      "fix leftover-notes: A note was left in the text: "TODO".",
      "fix repeated-words: A word is there twice: "the the".",
      "check short-forms: "RKS" is used 3 times but never explained.",
    ]
  `);
  expect(found).toEqual(Object.keys(CHECKS));
  expect(report.fix + report.check).toBe(SAMPLE_SLIPS);
});
