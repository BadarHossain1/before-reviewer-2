// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { CHECK_NAMES } from "./check-names";
import { checkPaper } from "./check-paper";
import { SAMPLE_SLIPS } from "./site";

test("reads a file, then tells about each check as it is done", async () => {
  const file = new File([new Uint8Array(readFileSync("public/sample-paper.docx"))], "sample.docx");
  const seen: string[] = [];
  const report = await checkPaper(file, (r) => seen.push(r.check));
  expect(seen).toHaveLength(Object.keys(CHECK_NAMES).length);
  expect(report.fix + report.check).toBe(SAMPLE_SLIPS);
});
