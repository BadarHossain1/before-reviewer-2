import { describe, expect, test } from "vitest";
import type { RawItem } from "@/lib/paper";
import { layoutPages, type Piece } from "./pdf-layout";

const SIZE = 10;
const widthOf = (text: string, size = SIZE) => text.length * size * 0.5;
/** A piece of text. `y` counts up from the bottom of the page, as in a PDF. */
const at = (text: string, x: number, y: number, o: Partial<Piece> = {}): Piece =>
  ({ text, x, y, size: SIZE, width: widthOf(text, o.size), font: "body", ...o });
/** Lines of text below each other, all starting at x. */
const lines = (texts: string[], x = 72, top = 700, o: Partial<Piece> = {}) => texts.map((t, i) => at(t, x, top - i * 12, o));
const page = (pieces: Piece[], width = 612, height = 792) => ({ width, height, pieces });
const show = (items: RawItem[]) => items.map((i) => (i.type === "table" ? i.rows : `${i.type === "heading" ? "# " : ""}${i.text}`));
const full = "The farms in the north were seen by all of us in the long and cold spring of that year, and we"; // a full line

describe("lines and words", () => {
  test("lines of one paragraph are joined, pieces of one line too", () => {
    const pieces = [at("We saw", 72, 700), at("many farms.", 72 + widthOf("We saw") + 4, 700), ...lines([full, "went home."], 72, 660)];
    expect(show(layoutPages([page(pieces)]))).toEqual(["We saw many farms.", `${full} went home.`]);
  });
  test("a word split at the end of a line is joined again", () => {
    expect(show(layoutPages([page(lines([`${full} experi-`, "ment was good."]))]))).toEqual([`${full} experiment was good.`]);
  });
  test("but not when it is written with a hyphen elsewhere, or is a range", () => {
    const text = [`${full} well-`, "known range was 12-", "14 in a well-known place."];
    expect(show(layoutPages([page(lines(text))]))).toEqual([`${full} well-known range was 12-14 in a well-known place.`]);
  });
  test("raised numbers", () => {
    const pieces = [at("It was known", 72, 700), at("12", 72 + 60, 704, { size: 6, width: 6 }), at("in 5 m", 142, 700), at("2", 172, 704, { size: 6, width: 3 }), at(".", 175, 700)];
    expect(show(layoutPages([page(pieces)]))).toEqual(["It was known [12] in 5 m^2."]);
  });
});

describe("paragraphs and headings", () => {
  test("a gap or an indent starts a new paragraph", () => {
    const pieces = [...lines([full, `${full}`, "ended here."]), at(`   ${full}`.trim(), 90, 664), at("and ended again.", 72, 652), at("After a gap.", 72, 620)];
    expect(show(layoutPages([page(pieces)]))).toEqual([`${full} ${full} ended here.`, `${full} and ended again.`, "After a gap."]);
  });
  test("a short line in another font is a heading", () => {
    const pieces = [at("2. Methods", 72, 720, { font: "bold" }), ...lines([full, full, "and then home."])];
    expect(show(layoutPages([page(pieces)]))).toEqual(["# 2. Methods", `${full} ${full} and then home.`]);
  });
  test("a whole paragraph in another font is not a list of headings", () => {
    const short = ["We saw many farms in the", "north and we went there to", "see how the cows were doing", "in the cold spring of that", "year."];
    const pieces = [at("Abstract", 72, 740, { font: "bold" }), ...lines(short, 72, 720, { font: "other", size: 9 }), ...lines([full, full, full, full, "and home."], 72, 620)];
    expect(show(layoutPages([page(pieces)])).slice(0, 2)).toEqual(["# Abstract", short.join(" ")]);
  });
  test("letters set wide apart are one word", () => {
    expect(show(layoutPages([page([at("A B S T R A C T", 72, 740), ...lines([full, "and home."], 72, 700)])]))[0]).toBe("# ABSTRACT");
  });
  test("a paragraph goes on over the page", () => {
    expect(show(layoutPages([page(lines([full, full], 72, 100)), page(lines(["went home.", ], 72, 720))]))).toEqual([`${full} ${full} went home.`]);
  });
  test("a caption starts a new paragraph", () => {
    expect(show(layoutPages([page(lines([full, "and we went home.", "Fig. 3 Cows in the north, seen by all of us in the long and cold spring of that year, and more", "of them."]))])))
      .toEqual([`${full} and we went home.`, "Fig. 3 Cows in the north, seen by all of us in the long and cold spring of that year, and more of them."]);
  });
  test("a line that only starts with the name of a figure does not", () => {
    expect(show(layoutPages([page(lines([full, "as we saw in the north, in", "Fig. 3 shows cows."]))]))).toEqual([`${full} as we saw in the north, in Fig. 3 shows cows.`]);
  });
  test("numbered references each get their own line", () => {
    const refs = ["1. Smith J. Farms of the north and how we saw them in the spring of that year, part one. 2020.", "2. Lee K. Farms. 2021.", "3. Roy P. More farms. 2022."];
    expect(show(layoutPages([page(lines(refs))]))).toEqual(refs);
  });
  test("also when a line above does not end in a full stop", () => {
    const refs = [`11. ${full}`, `12. ${full}`, "13. Roy P. More farms. 2022."];
    expect(show(layoutPages([page(lines(refs))]))).toEqual(refs);
  });
});

test("two columns are read left, then right, with a title across both", () => {
  const left = Array.from({ length: 12 }, (_, i) => `left line number ${String.fromCharCode(97 + i)} goes all the way over`);
  const right = Array.from({ length: 12 }, (_, i) => `right line number ${String.fromCharCode(97 + i)} goes all the way ov`);
  const title = at("A title that is so long that it goes over both of the columns here", 120, 740, { size: 14, font: "bold" });
  const [a, b, c] = show(layoutPages([page([title, ...lines(left, 50, 700), ...lines(right, 320, 700)])]));
  expect(a).toBe("# A title that is so long that it goes over both of the columns here");
  expect(`${b}${c ? ` ${c}` : ""}`).toBe([...left, ...right].join(" "));
});

describe("tables", () => {
  const grid = (rows: string[][], xs: number[], top: number) => rows.flatMap((r, i) => r.flatMap((t, c) => (t ? [at(t, xs[c], top - i * 14)] : [])));
  const rows = [["Model", "Accuracy", "Farms"], ["Ours", "82.4", "412"], ["Old one", "79.3", "398"]];
  test("aligned text becomes a table", () => {
    const pieces = [...lines([full, "and home."], 72, 740), at("Table 2. Scores", 72, 700), ...grid(rows, [72, 200, 320], 680), ...lines([full, "after it."], 72, 600)];
    expect(show(layoutPages([page(pieces)]))).toEqual([`${full} and home.`, "Table 2. Scores", rows, `${full} after it.`]);
  });
  test("an empty cell stays empty", () => {
    const holes = [["Model", "Accuracy", "Farms"], ["Ours", "", "412"], ["Old one", "79.3", ""], ["New one", "80.1", "77"]];
    expect(show(layoutPages([page(grid(holes, [72, 200, 320], 680))]))).toEqual([holes]);
  });
  test("a table in the left column does not mix with text in the right one", () => {
    const right = Array.from({ length: 14 }, (_, i) => `right line number ${String.fromCharCode(97 + i)} goes all the way ov`);
    const left = Array.from({ length: 9 }, (_, i) => `left line number ${String.fromCharCode(97 + i)} goes all the way over`);
    const items = show(layoutPages([page([...lines(left, 50, 700), ...grid(rows, [50, 150, 230], 580), ...lines(right, 320, 700)])]));
    expect(items).toContainEqual(rows);
    expect(items.filter((i) => typeof i === "string").join(" ")).toBe([...left, ...right].join(" "));
  });
  test("a wide table over two columns stays whole", () => {
    const text = (side: string) => Array.from({ length: 12 }, (_, i) => `${side} line number ${String.fromCharCode(97 + i)} goes all the way ov`);
    const wide = [["Model", "Accuracy", "Farms", "Cows"], ["Ours", "82.4", "412", "90"], ["Old one", "79.3", "398", "88"], ["New one", "70.1", "377", "12"]];
    const items = show(layoutPages([page([...grid(wide, [60, 200, 340, 480], 740), ...lines(text("left"), 50, 640), ...lines(text("right"), 320, 640)])]));
    expect(items[0]).toEqual(wide);
  });
});

describe("things that are not part of the paper", () => {
  const body = (n: number) => lines([full, `${full} page ${"abcde"[n]}.`], 72, 600 - n);
  test("the same line on every page, and page numbers", () => {
    const pages = [0, 1, 2, 3].map((n) => page([at("Journal of Farms 2026, 12", 72, 760), ...body(n), at(`${n + 1}`, 300, 30)]));
    expect(show(layoutPages(pages)).join(" ")).not.toMatch(/Journal|\b[1-4]\b/);
  });
  test("lines made of dots", () => {
    expect(show(layoutPages([page([...lines([full, "and home."]), at(". . . . . . . . . . . .", 72, 640)])]))).toEqual([`${full} and home.`]);
  });
  test("line numbers beside the text", () => {
    const numbered = Array.from({ length: 12 }, (_, i) => [at(`${i + 31}`, 40, 700 - i * 12), at(full, 72, 700 - i * 12)]).flat();
    expect(show(layoutPages([page(numbered)])).join(" ")).not.toMatch(/\d/);
  });
});
