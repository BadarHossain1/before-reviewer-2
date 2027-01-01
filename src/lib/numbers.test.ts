import { describe, expect, test } from "vitest";
import { findNumbers } from "@/lib/numbers";

const values = (text: string) => findNumbers(text).map((n) => n.value);

describe("numbers that count", () => {
  test.each([
    ["accuracy of 84.2% here", 84.2],
    ["about 84.2 % here", 84.2],
    ["1,204 patients", 1204],
    ["1 204 patients", 1204],
    ["a value of 0.05", 0.05],
    ["a value of .05", 0.05],
    ["a value of 0·94", 0.94],
    ["1.2 million people", 1_200_000],
    ["a 12mg dose", 12],
    ["fell by −3.5 points", 3.5],
  ])("%s", (text, value) => expect(values(text)).toEqual([value]));

  test("ranges give both ends", () => expect(values("0.89–0.96")).toEqual([0.89, 0.96]));
  test("percent is remembered, in signs or words", () => {
    expect(findNumbers("84.2%, 30 percent, 12").map((n) => n.percent)).toEqual([true, true, false]);
  });
  test("a long dash before a number is punctuation, not part of a name", () => {
    expect(findNumbers("disease—87.22% agreed").map((n) => n.raw)).toEqual(["87.22%"]);
  });
  test("both ends of a range are marked, and share the percent sign", () => {
    const pick = (text: string) => findNumbers(text).map((n) => [n.value, n.percent, n.range]);
    expect(pick("27–94% faster")).toEqual([[27, true, true], [94, true, true]]);
    expect(pick("0.91 (0.89 to 0.96), 0.5")).toEqual([[0.91, false, false], [0.89, false, true], [0.96, false, true], [0.5, false, false]]);
    expect(pick("0.70 [0.69, 0.73] and 0.6 (95% CI: 0.54; 0.64)").filter((n) => n[2]).map((n) => n[0])).toEqual([0.69, 0.73, 0.54, 0.64]);
    expect(pick("0.70, 0.71 and 0.85").some((n) => n[2])).toBe(false);
  });
  test("the last digit's size is remembered", () => {
    expect(findNumbers("84.2, 1204, 1.2 million").map((n) => n.step)).toEqual([0.1, 1, 100_000]);
  });
  test("start and end point at the number", () => {
    const text = "was 84.2% in";
    const [n] = findNumbers(text);
    expect(text.slice(n.start, n.end)).toBe("84.2%");
  });
});

test.each([
  "COVID-19", "GLP‐1", "GPT-4", "CD4", "Ham10000", "NCT00532779", "v1.2.3", "16S rRNA", "a 3D model",
  "as shown [12]", "as shown [3, 5–7]", "doi 10.1093/geroni/igaf122", "3.2 × 10−5",
])("not a number that counts: %s", (text) => {
  expect(values(text).filter((v) => v !== 3.2)).toEqual([]);
});
