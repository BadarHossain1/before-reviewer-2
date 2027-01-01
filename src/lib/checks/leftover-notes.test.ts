import { expect, test } from "vitest";
import { checkLeftoverNotes } from "./leftover-notes";
import { marked, paperOf, results } from "./testing";

test.each([
  ["TODO: add numbers", "TODO"], ["The dose is TBD.", "TBD"], ["Lorem ipsum dolor sit amet.", "Lorem ipsum"], ["This is known [insert citation].", "[insert citation]"],
  ["This is known [REF].", "[REF]"], ["This is known (citation needed).", "(citation needed)"], ["It rose by XX%.", "XX%"], ["[add more details here]", "[add more details here]"],
])("a note left behind: %s", (text, words) => {
  expect(results(checkLeftoverNotes, paperOf(text))).toEqual([`fix: A note was left in the text: "${words}".`]);
  expect(marked(checkLeftoverNotes, paperOf(text))).toEqual([words]);
});

test.each([
  "There is much to do here.", "We use the thoracic baseline dose (TBD). The TBD was low.", "Girls with 47,XXX were seen.",
  "We add Table 3 here.", "[Insert Table 3 about here]", "Shown before [Ref. 12].", "See [12].", "The insert [blue] was small.",
])("clean: %s", (text) => expect(results(checkLeftoverNotes, paperOf(text))).toEqual([]));

test("comments and tracked changes left in the Word file", () => {
  const paper = { ...paperOf("Text."), leftovers: { comments: 2, trackedChanges: 1 } };
  expect(results(checkLeftoverNotes, paper)).toEqual([
    "check: There are 2 comments still in the file.", "check: There is 1 tracked change still in the file.",
  ]);
});

test("(ref) in a table is the group to compare with, in the text it is a missing citation", () => {
  expect(results(checkLeftoverNotes, paperOf("Farms were cold.", [["Farm", "Ratio"], ["North", "1.00 (ref)"]]))).toEqual([]);
  expect(results(checkLeftoverNotes, paperOf("Farms were scored with a known scale (ref)."))).toEqual(['fix: A note was left in the text: "(ref)".']);
});
