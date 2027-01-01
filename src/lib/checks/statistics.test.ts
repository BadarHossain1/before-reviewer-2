import { expect, test } from "vitest";
import { checkStatistics } from "./statistics";
import { marked, paperOf, results } from "./testing";

const run = (...lines: string[]) => results(checkStatistics, paperOf(...lines));

test.each([
  "The groups differed, t(28) = 2.20, p = .036.", "It rose, F(1, 45) = 4.4, p < 0.05.", "It did not, t(27) = 0.25, p > 0.80.",
  "They were linked (χ^2(6) = 16.366, p = 0.012).", "They were linked (χ²(3, N = 120) = 17.04, p < 0.001).", "r(98) = 0.25, p = 0.012.",
  "One side only: t(28) = 2.20, p = .018.", "Cut off, not rounded: t(28) = 2.20, p = .03.",
  "With Bonferroni correction, t(28) = 2.20, p = .108.", "Layers t(3) = 5 and f(2) = 1, p2 = 3.",
])("clean: %s", (text) => expect(run(text)).toEqual([]));

test("a p-value that does not follow from the test", () => {
  const text = "The groups differed, t(28) = 2.20, p = .006, as we thought.";
  expect(run(text)).toEqual(["check: t(28) = 2.20 gives a p-value of about 0.036, but the text says p = .006."]);
  expect(marked(checkStatistics, paperOf(text))).toEqual(["t(28) = 2.20, p = .006"]);
  expect(run("It rose, F(2, 40) = 2.1, p < 0.05.")).toEqual(["check: F(2, 40) = 2.1 gives a p-value of about 0.14, but the text says p < 0.05."]);
  expect(run("It fell, χ2(2) = 21.4, p = 0.04.")).toEqual(["check: χ2(2) = 21.4 gives a p-value of less than 0.001, but the text says p = 0.04."]);
});

test("after a correction a p-value may be larger, but not smaller", () => {
  const far = "We used Bonferroni tests after this.";
  expect(run(far, "The groups were alike, t(27) = 0.25, p > 0.99.")).toEqual([]);
  expect(run(far, "The groups differed, t(28) = 2.20, p = .006.")).toHaveLength(1);
});

test("a p-value is never zero", () => {
  expect(run("It rose (p = 0.000).")).toEqual(["check: The text says p = 0.000, but a p-value is never exactly zero."]);
  expect(run("It rose (p = 0.000).", "It fell (P=.000).")).toEqual(["check: 2 p-values are written as exactly zero, but a p-value is never exactly zero."]);
  expect(run("It rose (p = 0.0004, p < 0.001).")).toEqual([]);
});

test.each([
  "AUC was 0.794 (95% CI: 0.766–0.822).", "OR: 1.24, 95% CI 0.75–2.06, P = 0.40.", "SMD = -0.93, 95% CI: -1.64 to -0.21.", "MD = −12.29 (95%CI = [−53.06, 28.48]).",
  "It was 74.1% (20/27; 95% CI 53.41%, 88.13%).", "It was 0.32 (95% CI 26.8% to 37.4%).", "In 120 dogs, the 95% CI was 3 to 9.", "Days: 1,214 (95% CI 1,100 to 1,300).",
  "RR 0.28, 95% CI 0.09 to 0. 82, n = 3.", "The 95% confidence intervals were wide in 2 of 5 groups.",
])("clean: %s", (text) => expect(run(text)).toEqual([]));

test("a value outside its own range", () => {
  expect(run("The OR was 0.58 (95% CI 0.80–0.90).")).toEqual(["check: 0.58 is outside its own range, 0.80 to 0.90."]);
  expect(run("The OR was 1.24, 95% CI: 2.06 to 0.75.")).toEqual(["check: This range goes from 2.06 to 0.75, from high to low."]);
});

test("it says what it looked at", () => {
  expect(checkStatistics(paperOf("t(28) = 2.20, p = .036 and 0.85 (95% CI 0.80-0.90).")).looked).toBe("We recalculated 1 p-value and looked at 1 confidence interval.");
});
