import { describe, expect, test } from "vitest";
import { checkPercentages } from "./percentages";
import { marked, paperOf, results } from "./testing";

const run = (...lines: Parameters<typeof paperOf>) => results(checkPercentages, paperOf(...lines));

describe("in the text", () => {
  test.each([
    ["Relapse was seen in 45/120 (35.7%) dogs.", "45/120 (35.7%)"],
    ["Relapse was seen in 45 of 120 dogs (35.7%).", "45 of 120 dogs (35.7%)"],
    ["Relapse was seen in 45 out of the 120 (35.7 %).", "45 out of the 120 (35.7 %)"],
    ["Relapse was seen in 45 (35.7%) of 120 dogs.", "45 (35.7%) of 120"],
    ["Relapse was common: 35.7% (45/120).", "35.7% (45/120)"],
    ["Relapse was common (45/120, 35.7%).", "45/120, 35.7%"],
  ])("does not add up: %s", (text, words) => {
    expect(run(text)).toEqual(["fix: 45 out of 120 is 37.5%, not 35.7%."]);
    expect(marked(checkPercentages, paperOf(text))).toEqual([words]);
  });
  test.each([
    "We saw 45/120 (37.5%).", "We saw 45/120 (38%).", "We saw 45/120 (37%).", "We saw 45 of 120 (37.5%).",
    "We saw 1,204/2,408 (50%).", "In 12/2020 (35.7%) we began.", "We saw 45 (37.5%) of 120 dogs.",
    "Of 120 dogs, 45 (35.7%) relapsed.", "Blood pressure was 120/80 (35%).", "In groups 1 of 3 (20%).",
  ])("clean: %s", (text) => expect(run(text)).toEqual([]));
});

test("the same wrong total many times becomes one result, with the total that fits", () => {
  const paper = paperOf(
    "We asked 1450 people.", "Money was short (922/1540; 63.6%) and prices rose (920/1540; 63.4%).", "Work stopped (344/1540; 23.7%).", "We saw 45/120 (35.7%).",
  );
  expect(results(checkPercentages, paper)).toEqual([
    "fix: 3 percentages do not fit \"out of 1,540\". They would fit 1,450.", "fix: 45 out of 120 is 37.5%, not 35.7%.",
  ]);
  expect(marked(checkPercentages, paper).slice(0, 3)).toEqual(["922/1540; 63.6%", "920/1540; 63.4%", "344/1540; 23.7%"]);
});

describe("in tables", () => {
  const rows = [
    ["", "Cases (n = 120)", "Controls (N=80)"],
    ["Male", "45 (37.5)", "40 (50.0)"], ["Smoker", "30 (25.0)", "20 (25.0)"], ["Urban", "60 (50.0)", "8 (10.0)"],
    ["Diabetes", "12 (10.0)", "16 (20.0)"], ["Asthma", "6 (5.0)", "4 (5.0)"],
  ];
  const change = (row: number, column: number, text: string) => rows.map((r, i) => (i === row ? r.with(column, text) : r));
  test("clean when all agree", () => expect(run("Table 1. Groups", rows)).toEqual([]));
  test("one that differs from the rest of its column is shown", () => {
    expect(run("Table 1. Groups", change(2, 1, "30 (52.0)"))).toEqual(["check: Table 1: 30 out of 120 is 25.0%, not 52.0%."]);
  });
  const longer = [...rows, ...["Married", "Employed", "Retired", "Insured", "Rural"].map((r, i) => [r, `${(i + 1) * 12} (${(i + 1) * 10}.0)`, "8 (10.0)"])];
  test("quiet when two rows share a smaller group", () => {
    expect(run("Table 1. Groups", [...longer, ["Dog", "30 (60.0)", "8 (10.0)"], ["Cat", "20 (40.0)", "8 (10.0)"]])).toEqual([]);
  });
  test("a mean with its spread is not a percentage", () => {
    expect(run("Table 1. Groups", [...longer, ["Age, mean (SD)", "19 (7.6)", "18 (7.1)"]])).toEqual([]);
  });
  test("quiet when many differ, because the column counts something else", () => {
    const other = rows.map((r, i) => (i === 0 ? r : [r[0], `${i * 10} (${i * 3}.1)`, r[2]]));
    expect(run("Table 1. Groups", other)).toEqual([]);
  });
});

test("it says what it looked at", () => {
  expect(checkPercentages(paperOf("We saw 45/120 (37.5%) and 3/4 (75%).")).looked).toBe("We recalculated 2 percentages.");
  expect(checkPercentages(paperOf("No numbers.")).looked).toBe("We found no percentages that could be recalculated.");
});
