// @vitest-environment jsdom
import { describe, expect, test } from "vitest";
import { makeDocx, para } from "../../../tests/make-docx";
import { makePdf } from "../../../tests/make-pdf";
import { readPaper } from ".";

const LINE = "We went to the farm and we saw that all of the cows were looking at us for a long time.";
const file = (data: ArrayBuffer | string, name: string) => new File([data], name);

describe("readPaper looks at the file, not at its name", () => {
  test("Word and PDF", async () => {
    expect((await readPaper(file(await makeDocx([para(LINE)]), "paper.pdf"))).source).toBe("docx");
    expect((await readPaper(file(makePdf([[LINE, LINE]]), "paper.docx"))).source).toBe("pdf");
  });
  test("other files", async () => {
    await expect(readPaper(file("hello", "paper.docx"))).rejects.toMatchObject({ code: "wrong-type" });
    await expect(readPaper(file("", "paper.docx"))).rejects.toMatchObject({ code: "empty" });
    await expect(readPaper(file(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0, 0]).buffer, "paper.doc"))).rejects.toMatchObject({ code: "old-word" });
  });
  test("a very big file is refused before it is read", async () => {
    const big = file("%PDF-", "big.pdf");
    Object.defineProperty(big, "size", { value: 101 * 1024 * 1024 });
    await expect(readPaper(big)).rejects.toMatchObject({ code: "too-big" });
  });
});
