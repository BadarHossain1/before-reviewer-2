import { buildPaper, type RawItem } from "@/lib/paper";
import { describe, expect, test } from "vitest";
import { checkFiguresTables } from "./figures-tables";
import { marked, paperOf, results } from "./testing";

const caps = ["Figure 1. Map", "Figure 2. Plan", "Table 1. Farms", "Table 2. Scores"];
const all = "See Figure 1, Fig. 2, Table 1 and Table 2.";
const run = (...lines: string[]) => results(checkFiguresTables, paperOf(...lines));

test("clean when everything matches", () => {
  const paper = paperOf(all, ...caps);
  expect(results(checkFiguresTables, paper)).toEqual([]);
  expect(checkFiguresTables(paper).looked).toBe("We matched 2 figures and 2 tables with 4 mentions in the text.");
});

test("mentioned, but not there", () => {
  const paper = paperOf(all, "Results are in Table 4.", ...caps);
  expect(results(checkFiguresTables, paper)).toEqual(["fix: Table 4 is mentioned, but this file has no caption for it."]);
  expect(marked(checkFiguresTables, paper)).toEqual(["Table 4"]);
  expect(results(checkFiguresTables, { ...paper, source: "pdf" })[0]).toMatch(/^check: /);
});

test("there, but never mentioned", () => {
  expect(run("See Figure 1, Table 1 and Table 2.", ...caps)).toEqual(["check: Figure 2 is never mentioned in the text."]);
});

test("several never mentioned become one result", () => {
  const paper = paperOf("See Table 1.", ...caps);
  expect(results(checkFiguresTables, paper)).toEqual([
    "check: Figures 1 and 2 are never mentioned in the text.", "check: Table 2 is never mentioned in the text.",
  ]);
  expect(marked(checkFiguresTables, paper)).toEqual(["Figure 1", "Figure 2", "Table 2"]);
});

describe("a thesis, where figures are numbered by chapter", () => {
  test("clean when all match", () => {
    expect(run("See Figure 4.1, Figures 5.1 and 5.2, and Table 3.1.", "Figure 4.1: Map", "Figure 5.1: Plan", "Figure 5.2. Farm", "Table 3.1: Scores")).toEqual([]);
  });
  test("a missing one, a jump and a quiet one", () => {
    expect(run("See Figure 4.1 and Figure 4.4.", "Figure 4.1: Map", "Figure 4.3: Plan")).toEqual([
      "check: Figure 4.4 is mentioned, but this file has no caption for it.", "check: Figure 4.3 is never mentioned in the text.", "check: The numbering jumps over Figure 4.2.",
    ]);
  });
  test("a sentence that starts with the number is not a caption", () => {
    expect(run("Table 3.1 positions our farms.", "Table 3.1. Farms")).toEqual([]);
  });
  test("the list of figures at the start is not part of the text", () => {
    expect(run("# List of Tables VII", "# List of Figures", "Figure 9. Old map", "# 1. Start", "See Figure 1.", "Figure 1. Map")).toEqual([]);
  });
});

test("two different tables with one number", () => {
  expect(run("See Table 1.", "Table 1. Farms in the north", "Table 1. Scores of all cows")).toEqual(["fix: 2 different tables are called Table 1."]);
  expect(run("See Table 1.", "Table 1. Farms in the north", "Table 1. Farms in the north (continued)")).toEqual([]);
});

describe("a PDF can be read badly, so we say less", () => {
  const pdf = (...lines: (string | string[][])[]) => results(checkFiguresTables, buildPaper("pdf", lines.map((l): RawItem => (typeof l === "string" ? { type: "paragraph", text: l } : { type: "table", rows: l }))));
  test("a line of text that starts with the number is not a second caption", () => {
    expect(pdf("The loss is shown in", "Fig. 1. [3] suggested that it falls.", "Fig. 1. Loss of the model")).toEqual([]);
  });
  test("a caption inside a table, or stuck to other text, is not missing", () => {
    expect(pdf("See Table 1 and Table 2.", "Table 1. Farms", [["Table 2: Scores", "a"], ["b", "c"]])).toEqual([]);
    expect(pdf("See Table I and Table II.", "TABLE I", "Benchmark Tools Query TABLE II")).toEqual([]);
  });
  test("one that is really not there is still found", () => {
    expect(pdf("See Table 1 and Table 2.", "Table 1. Farms")).toEqual(["check: Table 2 is mentioned, but we could not find its caption."]);
  });
});

test("long lists are kept short", () => {
  const many = Array.from({ length: 9 }, (_, i) => `Figure ${i + 1}. Map`);
  expect(run("See Figure 5 and Figure 7.", ...many)).toEqual(["check: Figures 1 to 4, 6, 8 and 9 are never mentioned in the text."]);
});

test("Table S1 is not Table 1", () => {
  expect(run(all, ...caps, "Table S1. More farms")).toEqual([]);
  expect(run("See Table S1.", "Table S1. More farms")).toEqual([]);
});

test("a gap in the numbers", () => {
  expect(run(all, "See Figure 4.", ...caps, "Figure 4. End")).toEqual(["check: The numbering jumps over Figure 3."]);
});

test.each(["Figs. 1–2", "Figures 1 and 2", "Figs 1, 2", "Fig. 1a and Fig. 2b–d", "Figures 1A,B and 2C", "figure 1 and figure 2", "Fig 1 and 2", "Figures 1 & 2", "Figs. 1 to 2", "Fig. (1) and Figure (2)", "Figs. (1, 2)", "Figure 1– Figure 2"])(
  "counts as mentioning both: %s", (words) => expect(run(`See ${words}.`, "Figure 1. Map", "Figure 2. Plan")).toEqual([]));

test("roman numbers", () => {
  expect(run("See Table I and Table II.", "Table I. Farms", "Table II. Scores")).toEqual([]);
});

test.each([
  "See Figure S1 and Table A1.", "See Supplementary Table 9.", "See Supplementary Tables 1–6 and Figs. 1–9.", "See Supplementary materials Table 9.", "See Supplemental Information, Fig. 9.", "See Figure 9 of Smith et al.", "As in Table 9 in [12].", "See Fig. 9 from Lee and Kim.",
  "See Additional file 1: Table 9.", "See Extended Data Fig. 9.", "Table 1 and 45 farms.", "See Figure 2.9.",
])("belongs to another file, or is not a mention: %s", (text) => expect(run(all, text, ...caps)).toEqual([]));

test("two captions in one line both count", () => {
  expect(run("See Figures 1 and 2.", "Figure 1. Map of farms Figure 2: Plan of farms")).toEqual([]);
});

test("when a paper has no captions at all, it says so once", () => {
  expect(run("See Figure 1, Figure 2 and Figure 3.")).toEqual(["check: The text mentions 3 figures, but we found no figure captions in this file."]);
});

test("in a PDF, a caption that is stuck to other text still counts", () => {
  const paper = buildPaper("pdf", [
    { type: "paragraph", text: "The cows are in Fig. 1 and the farms in Fig. 2." },
    { type: "paragraph", text: "Fig. 1. Cows in spring" }, { type: "paragraph", text: "They were looking at us. Fig. 2 Farms in the north" },
  ]);
  expect(results(checkFiguresTables, paper)).toEqual([]);
});

test("in a PDF, Figure 2 is not the caption of a missing Table 2", () => {
  const paper = buildPaper("pdf", ["See Table 2; it is clear. Also Table 1 and Figure 2.", "TABLE 1 | Farms in the north", "FIGURE 2 | Cows in the south"].map((text): RawItem => ({ type: "paragraph", text })));
  expect(results(checkFiguresTables, paper)).toContain("check: Table 2 is mentioned, but we could not find its caption.");
});
