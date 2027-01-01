import { expect, test } from "vitest";
import { checkBrokenLinks } from "./broken-links";
import { marked, paperOf, results } from "./testing";

test.each([
  ["As shown in Error! Reference source not found., it rose.", "Error! Reference source not found"],
  ["See Error! Bookmark not defined.", "Error! Bookmark not defined"],
  ["As shown in Table ??, it rose.", "Table ??"], ["See Fig. ?? here.", "Fig. ??"], ["This is known [?].", "[?]"], ["This is known [3, ?].", "[3, ?]"],
])("broken: %s", (text, words) => {
  expect(results(checkBrokenLinks, paperOf(text))).toEqual([`fix: A link in the text is broken: "${words}".`]);
  expect(marked(checkBrokenLinks, paperOf(text))).toEqual([words]);
});

test.each(["Why does this happen??", "Is it in the table?", "See Table 2.", "An error! It was found."])("clean: %s", (text) =>
  expect(results(checkBrokenLinks, paperOf(text))).toEqual([]));

test("found inside a table too", () => {
  expect(marked(checkBrokenLinks, paperOf([["Smith [?]", "4.1"], ["Lee", "3.2"]]))).toEqual(["[?]"]);
});

test("letters that were broken when the file was converted", () => {
  const paper = paperOf("He said \u00e2\u20ac\u0153calm\u00e2\u20ac? to G\u00c3\u00b3mez.", "All is well in Bogot\u00e1, \u00c2ngela.");
  expect(results(checkBrokenLinks, paper)).toEqual(['fix: Some letters or marks are broken in 1 place, such as "\u00e2\u20ac\u0153".']);
});

test("a question mark between reference numbers", () => expect(marked(checkBrokenLinks, paperOf("A long goal [32, 49? ] of ours."))).toEqual(["[32, 49? ]"]));
