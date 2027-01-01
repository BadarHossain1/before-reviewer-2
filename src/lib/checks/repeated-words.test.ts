import { expect, test } from "vitest";
import { buildPaper } from "@/lib/paper";
import { checkRepeatedWords } from "./repeated-words";
import { marked, paperOf, results } from "./testing";

const run = (...lines: string[]) => results(checkRepeatedWords, paperOf(...lines));

test("a word that is there twice", () => {
  const paper = paperOf("We took the the mean of all farms.", "Here the proposed proposed model won.");
  expect(results(checkRepeatedWords, paper)).toEqual(['fix: A word is there twice: "the the".', 'fix: A word is there twice: "proposed proposed".']);
  expect(marked(checkRepeatedWords, paper)).toEqual(["the the", "proposed proposed"]);
});

test.each([
  "We know that that is so, and it had had time.", "Cells in in vitro models.", "An in in-person visit.", "The delta delta Ct way.", "Margaritifera margaritifera lives here.",
  "Group A. A farm.", "The AN an the.", "We saw 12 12 cows.", "It is. Is it?", "the The Hague office",
])("clean: %s", (text) => expect(run(text)).toEqual([]));

test("also in a table", () => expect(results(checkRepeatedWords, paperOf([["We used the the pack", "control control"]]))).toEqual(['fix: A word is there twice: "the the".']));

test("not in the reference list", () => expect(run("Text [1].", "# References", "1. Smith J. The the farms. 2020.")).toEqual([]));

test("in a PDF, words in a picture are not a sentence", () => {
  const pdf = (text: string) => results(checkRepeatedWords, buildPaper("pdf", [{ type: "paragraph", text }]));
  expect(pdf("Stack Stack Stack forecast forecast forecast")).toEqual([]);
  expect(pdf("We use the hour and and a time index.")).toEqual(['check: A word is there twice: "and and".']);
});
