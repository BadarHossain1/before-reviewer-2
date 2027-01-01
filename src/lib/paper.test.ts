import { describe, expect, test } from "vitest";
import { buildPaper, type RawItem } from "@/lib/paper";

const h = (text: string): RawItem => ({ type: "heading", text });
const p = (text: string): RawItem => ({ type: "paragraph", text });
const partsOf = (items: RawItem[]) => buildPaper("docx", items).blocks.map((b) => b.part);

describe("finding the abstract", () => {
  test("from a heading, ending at the introduction", () => {
    expect(partsOf([p("A Title"), h("Abstract"), p("We did it."), h("1. Introduction"), p("Text")])).toEqual([
      "front", "abstract", "abstract", "body", "body",
    ]);
  });
  test("when the word and the text share one paragraph, ending at keywords", () => {
    expect(partsOf([p("Abstract: We did it."), p("Keywords: eggs"), p("Text")])).toEqual(["abstract", "body", "body"]);
    expect(partsOf([p("Abstract—We did it."), p("Index Terms—eggs")])).toEqual(["abstract", "body"]);
  });
  test("with parts inside it, ending when a part name comes back", () => {
    const items = [h("Abstract"), h("Background"), p("a"), h("Methods"), p("b"), h("Background"), p("c"), h("Methods")];
    expect(partsOf(items)).toEqual([
      "abstract", "abstract", "abstract", "abstract", "abstract", "body", "body", "body",
    ]);
  });
  test("with no parts inside it, any heading ends it", () => {
    expect(partsOf([h("Abstract"), p("a"), h("Results"), p("b")])).toEqual(["abstract", "abstract", "body", "body"]);
  });
  test("with parts inside it, ending at the introduction", () => {
    const items = [h("Abstract"), h("Methods"), p("a"), h("Conclusion"), p("b"), h("Introduction"), p("c")];
    expect(partsOf(items).slice(4)).toEqual(["abstract", "body", "body"]);
  });
  test("ending where an introduction with no heading starts to cite", () => {
    const words = "We studied many farms in detail. ".repeat(20);
    for (const intro of ["Farms matter (1, 2) and always did (3-5).", "Farms matter [1]."]) {
      const paper = buildPaper("docx", [
        { type: "heading", text: "Abstract" }, { type: "paragraph", text: words }, { type: "paragraph", text: intro },
        { type: "paragraph", text: "More of the introduction." },
      ]);
      expect(paper.blocks.map((b) => b.part)).toEqual(["abstract", "abstract", "body", "body"]);
    }
  });
  test("a sentence that starts with the word Abstract is not an abstract", () => {
    expect(partsOf([p("Abstract concepts are hard to measure.")])).toEqual(["body"]);
  });
});

test("everything after References is marked, until an appendix", () => {
  const items = [h("Abstract"), p("a"), h("Introduction"), p("b"), h("References"), p("[1] Smith"), h("Appendix A"), p("c")];
  expect(partsOf(items).slice(4)).toEqual(["references", "references", "body", "body"]);
});

describe("captions and tables", () => {
  const rows = [["Model", "Accuracy"], ["Ours", "82.4"]];
  test("a caption names the table after it", () => {
    const paper = buildPaper("docx", [h("Results"), p("Table 2. Accuracy of each model"), { type: "table", rows }]);
    expect(paper.blocks[1].kind).toBe("caption");
    expect(paper.tables[0]).toMatchObject({ label: "Table 2", place: { section: "Results" } });
  });
  test("a caption below the table also names it", () => {
    const paper = buildPaper("docx", [p("Text"), { type: "table", rows }, p("TABLE IV: ACCURACY")]);
    expect(paper.tables[0].label).toBe("Table IV");
  });
  test("a normal sentence about a table is not a caption", () => {
    const paper = buildPaper("docx", [p("Table 2 shows that our model wins."), p("Figure 3 Flow of patients")]);
    expect(paper.blocks.map((b) => b.kind)).toEqual(["paragraph", "caption"]);
  });
});

test("tables and captions placed after the references belong to the paper", () => {
  const paper = buildPaper("docx", [
    { type: "heading", text: "References" }, { type: "paragraph", text: "1. Smith 2020." },
    { type: "paragraph", text: "Table 1. Scores" }, { type: "table", rows: [["A", "392"]] }, { type: "paragraph", text: "Values are means." },
  ]);
  expect(paper.blocks.map((b) => b.part)).toEqual(["references", "references", "body", "body"]);
  expect(paper.tables[0]).toMatchObject({ part: "body", label: "Table 1", place: { section: "After the references" } });
});

test("a very long heading is really a paragraph", () => {
  const paper = buildPaper("docx", [{ type: "heading", text: "Results" }, { type: "heading", text: "We saw many farms ".repeat(8) }]);
  expect(paper.blocks.map((b) => [b.kind, b.place.section])).toEqual([["heading", "Results"], ["paragraph", "Results"]]);
});

test("blocks know their section", () => {
  const paper = buildPaper("pdf", [h("Results"), { type: "paragraph", text: "x", page: 4 }]);
  expect(paper.blocks[1].place).toEqual({ section: "Results", page: 4 });
});

describe("an abstract with no heading", () => {
  const h = (text: string): RawItem => ({ type: "heading", text });
  const p = (text: string): RawItem => ({ type: "paragraph", text });
  const long = `We saw 412 farms. ${"It was cold and the cows were looking at us for a long time. ".repeat(8)}`.trim();
  const parts = (items: RawItem[]) => buildPaper("pdf", items).blocks.filter((b) => b.part === "abstract").map((b) => b.text);

  test("is the text right above the keywords", () => {
    expect(parts([h("A title"), p("Ann Lee [1], Bo Roy [2]"), p(long), p("Keywords Farms, cows"), p("Farms are places with cows.")])).toEqual([long]);
  });
  test("with parts inside it", () => {
    expect(parts([h("A title"), p(`Objective: ${long}`), p(`Results: ${long}`), p("KEYWORDS"), p("Farms are places.")])).toHaveLength(2);
  });
  test("is not the licence or the addresses above the keywords", () => {
    expect(parts([p(`© 2026 Lee and Roy. ${long}`), p("Keywords: farms"), h("Introduction"), p(long)])).toEqual([]);
  });
  test("is not guessed when keywords come late", () => {
    expect(parts([h("Introduction"), ...Array.from({ length: 70 }, () => p(long)), p("Keywords: farms")])).toEqual([]);
  });
  test("starts at Background or Aims, even with no keywords", () => {
    expect(parts([h("A title"), p(`Aims ${long}`), p(`Methods and results ${long}`), h("Introduction"), p(long)])).toHaveLength(2);
    expect(parts([h("A title"), p(`Background: ${long}`), p(`Methods: ${long}`), h("Introduction"), p(long)])).toHaveLength(2);
  });
});

describe("pages of a PDF", () => {
  const h = (text: string): RawItem => ({ type: "heading", text });
  const p = (text: string): RawItem => ({ type: "paragraph", text });
  test("names and addresses before the introduction are not the text", () => {
    expect(buildPaper("pdf", [p("Ann Lee [1], Bo Roy [2]"), h("1 Introduction"), p("Farms.")]).blocks.map((b) => b.part)).toEqual(["front", "body", "body"]);
  });
  test("a reference list can go on after the thank-you notes", () => {
    const items = [h("Introduction"), h("References"), p("1. Lee A. Farms."), p("2. Roy B. Cows."), h("Funding"), p("None."), p("3. Kim C. Milk."), p("4. Das D. Barns.")];
    expect(buildPaper("pdf", items).blocks.slice(4).map((b) => b.part)).toEqual(["body", "body", "references", "references"]);
  });
  test("journal lines inside the abstract are not part of it", () => {
    const items = [h("Abstract"), p("We saw 412 farms."), p("Received: 13 May 2026"), p("https://doi.org/10.1/99887"), p("They were cold."), h("Introduction")];
    expect(buildPaper("pdf", items).blocks.filter((b) => b.part === "abstract").map((b) => b.text)).toEqual(["Abstract", "We saw 412 farms.", "They were cold."]);
  });
});
