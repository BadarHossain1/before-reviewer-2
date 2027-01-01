import { describe, expect, test } from "vitest";
import { buildPaper, type RawItem } from "@/lib/paper";
import { checkReferences } from "./references";
import { marked, paperOf, results } from "./testing";

const list = (n: number, mark = (i: number) => `${i}. `) => ["# References", ...Array.from({ length: n }, (_, i) => `${mark(i + 1)}Smith J. A paper about farms. 2020.`)];
const run = (...lines: string[]) => results(checkReferences, paperOf(...lines));

test("clean when all match", () => {
  const paper = paperOf("Known [1, 2] and shown [3-5].", ...list(5));
  expect(results(checkReferences, paper)).toEqual([]);
  expect(checkReferences(paper).looked).toBe("We matched 5 references with 2 places where you cite them.");
});

test("cited, but not in the list", () => {
  const paper = paperOf("Known [1-5] and new [6].", ...list(5));
  expect(results(checkReferences, paper)).toEqual(["fix: Reference 6 is cited, but the list ends at 5."]);
  expect(marked(checkReferences, paper)).toEqual(["[6]"]);
});

test("in the list, but never cited", () => {
  expect(run("Known [1, 3] and [4].", ...list(5))).toEqual(["check: References 2 and 5 are in the list but never cited."]);
  expect(run("Known [1-4].", ...list(5))).toEqual(["check: Reference 5 is in the list but never cited."]);
});

describe("other ways to write it", () => {
  test.each([
    ["long dash", "Known [1–3], [4] and [5]."], ["spaces", "Known [1 , 2; 3] and [4 - 5]."], ["in a table note", "Known [1, 2, 3, 4]. Table 1. Farms [5]."],
  ])("%s", (_, text) => expect(run(text, ...list(5))).toEqual([]));
  test("round brackets", () => expect(run("Known (1, 2), shown (3) and told (4, 5).", ...list(5))).toEqual([]));
  test("square numbers in the list", () => expect(run("Known [1-5].", ...list(5, (i) => `[${i}] `))).toEqual([]));
  test("a list numbered by Word has no numbers in its text, so we are less sure", () => {
    expect(run("Known [1-5] and new [6].", ...list(5, () => ""))).toEqual(["check: Reference 6 is cited, but the list ends at 5."]);
  });
});

test("an interval is not a citation", () => {
  expect(run("Known [1-5]. The score range [0, 10] and median 7 (IQR [6, 9]) held.", ...list(5))).toEqual([]);
});

test.each([
  "Ages were alike (39 [33–42] years).", "We tried sizes of [5, 256] units.",
])("numbers that are not citations: %s", (text) => expect(run("Known [1-5].", text, ...list(5))).toEqual([]));

test("in round brackets, settings and counts are not citations", () => {
  expect(run("Known (1, 2), shown (3) and told (4, 5). Layers had few neurons (4, 32, 64, 128), in the range (0, 1).", ...list(5))).toEqual([]);
  expect(results(checkReferences, paperOf("Known (1, 2), shown (3) and told (4, 5).", [["Yes", "61.6% (53)"], ["No", "farms (45)"]], ...list(5)))).toEqual([]);
});

test("a missing comma is found", () => {
  expect(run("Known [1-5] and [8]. It improves life [67].", ...list(8))).toEqual([
    "fix: Reference 67 is cited, but the list ends at 8.", "check: References 6 and 7 are in the list but never cited.",
  ]);
});

test("when most of the list cannot be matched, it says so instead of guessing", () => {
  expect(checkReferences(paperOf("Known [1, 2, 3].", ...list(20))).skipped).toBe("We could not match the citations in this paper with its reference list.");
});

test("papers that cite by name are skipped, not called clean", () => {
  const skipped = (...l: string[]) => checkReferences(paperOf(...l)).skipped;
  expect(skipped("Known (Smith, 2020).", ...list(5, () => ""))).toBe("This paper does not use numbered references.");
  expect(skipped("Known [1, 2, 3].")).toBe("We could not find a reference list.");
});

describe("in a PDF the list may be read badly", () => {
  const pdf = (body: string, ...refs: string[]) => {
    const paper = buildPaper("pdf", [body, "# References", ...refs].map((t) => (t.startsWith("# ") ? { type: "heading", text: t.slice(2) } : { type: "paragraph", text: t })));
    return results(checkReferences, paper);
  };
  const entry = (i: number) => `${i}. Smith J. Farms, part one. 2020.`;
  test("so a missing one is never a sure result", () => {
    expect(pdf("Known [1, 2], shown [3] and told [4-6].", ...[1, 2, 3, 4, 6].map(entry))).toEqual(["check: Reference 5 is cited, but it is not in the list."]);
  });
  test("and one that is stuck to the entry before it is not missing", () => {
    expect(pdf("Known [1, 2], shown [3] and told [4-6].", entry(1), entry(2), entry(3), `${entry(4)} ${entry(5)}`, entry(6))).toEqual([]);
  });
  test("and when many are missing, we say we could not read the list", () => {
    const paper = buildPaper("pdf", [["paragraph", "Known [1, 2], shown [3] and told [4-12]."], ["heading", "References"], ...[1, 2, 3, 4, 5, 6, 7].map((i) => ["paragraph", entry(i)])].map(([type, text]) => ({ type, text }) as RawItem));
    expect(checkReferences(paper)).toMatchObject({ findings: [], skipped: "We could not read the whole reference list in this PDF. Word gives a better check." });
  });
});
