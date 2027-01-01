// @vitest-environment jsdom
import { describe, expect, test } from "vitest";
import { makePdf } from "../../../tests/make-pdf";
import { readPdf } from "./pdf";

const TEXT = [
  "Abstract", "We studied 412 farms and found that the milk was better on 84.2% of them in the cold spring.",
  "1. Introduction", "Farms are places with cows. We wanted to know more about them, so we went there and looked.",
  "References", "1. Smith J. Farms. 2020.",
];

describe("readPdf", () => {
  test("reads the text, the page and the parts of the paper", async () => {
    const paper = await readPdf(makePdf([TEXT, ["2. Results", "On 398 farms we saw a cow that was looking back at us for a long time."]]));
    expect(paper.source).toBe("pdf");
    expect(paper.blocks.find((b) => b.part === "abstract" && b.kind === "paragraph")?.text).toBe(TEXT[1]);
    expect(paper.blocks.at(-1)?.place.page).toBe(2);
  });
  test("always says that Word is better", async () => {
    expect((await readPdf(makePdf([TEXT]))).notices).toContain("Word gives a better check.");
  });
  test("a page with no text is a scan", async () => {
    await expect(readPdf(makePdf([[], []]))).rejects.toMatchObject({ code: "scanned" });
  });
  test("a locked file", async () => {
    await expect(readPdf(makePdf([TEXT], { locked: true }))).rejects.toMatchObject({ code: "password" });
  });
  test("a broken file, and an empty one", async () => {
    await expect(readPdf(new TextEncoder().encode("%PDF-1.7 and then nothing").buffer)).rejects.toMatchObject({ code: "damaged" });
    await expect(readPdf(new ArrayBuffer(0))).rejects.toMatchObject({ code: "empty" });
  });
  test("the given data can still be used afterwards", async () => {
    const data = makePdf([TEXT]);
    await readPdf(data);
    expect(data.byteLength).toBeGreaterThan(0);
  });
});
