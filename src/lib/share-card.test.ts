import { expect, test } from "vitest";
import { shareText } from "./share-card";

// Both functions take only a number, so no words from a paper can get out.
test.each([
  [5, "Last Look found 5 slips before Reviewer 2 did."],
  [1, "Last Look found 1 slip before Reviewer 2 did."],
  [0, "Last Look found no slips. Your move, Reviewer 2."],
])("%i slips", (found, text) => expect(shareText(found)).toBe(text));
