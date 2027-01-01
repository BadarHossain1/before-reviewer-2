import { expect, test } from "vitest";
import { excerpt } from "./excerpt";

const quote = (text: string, slip: string) => ({ text, start: text.indexOf(slip), end: text.indexOf(slip) + slip.length, place: { section: "Results" } });

test("a short text is shown whole", () => {
  expect(excerpt(quote("We saw 42 farms.", "42"))).toEqual({ before: "We saw ", slip: "42", after: " farms." });
});
test("a long one is cut at a space, with dots", () => {
  const { before, slip, after } = excerpt(quote(`${"word ".repeat(60)}42 ${"more ".repeat(60)}`, "42"));
  expect(slip).toBe("42");
  expect(before).toMatch(/^… word/);
  expect(after).toMatch(/more …$/);
  expect(before.length + after.length).toBeLessThan(240);
});
test("a very long slip is cut too", () => {
  const long = "x".repeat(900);
  expect(excerpt(quote(long, long)).slip.length).toBeLessThan(260);
});
