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
