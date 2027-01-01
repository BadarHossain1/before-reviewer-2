import { describe, expect, test } from "vitest";
import { buildPaper, type RawItem } from "@/lib/paper";
import { checkReferences } from "./references";
import { marked, paperOf, results } from "./testing";

const list = (n: number, mark = (i: number) => `${i}. `) => ["# References", ...Array.from({ length: n }, (_, i) => `${mark(i + 1)}Smith J. A paper about farms. 2020.`)];
const run = (...lines: string[]) => results(checkReferences, paperOf(...lines));

test("clean when all match", () => {
  const paper = paperOf("Known [1, 2] and shown [3-5].", ...list(5));
  expect(results(checkReferences, paper)).toEqual([]);
  expect(checkReferences(paper).looked).toBe("We matched 5 references with 2 places where you cite them.");
});

test("cited, but not in the list", () => {
  const paper = paperOf("Known [1-5] and new [6].", ...list(5));
  expect(results(checkReferences, paper)).toEqual(["fix: Reference 6 is cited, but the list ends at 5."]);
  expect(marked(checkReferences, paper)).toEqual(["[6]"]);
});

test("in the list, but never cited", () => {
  expect(run("Known [1, 3] and [4].", ...list(5))).toEqual(["check: References 2 and 5 are in the list but never cited."]);
  expect(run("Known [1-4].", ...list(5))).toEqual(["check: Reference 5 is in the list but never cited."]);
});

describe("other ways to write it", () => {
  test.each([
    ["long dash", "Known [1–3], [4] and [5]."], ["spaces", "Known [1 , 2; 3] and [4 - 5]."], ["in a table note", "Known [1, 2, 3, 4]. Table 1. Farms [5]."],
  ])("%s", (_, text) => expect(run(text, ...list(5))).toEqual([]));
  test("round brackets", () => expect(run("Known (1, 2), shown (3) and told (4, 5).", ...list(5))).toEqual([]));
  test("square numbers in the list", () => expect(run("Known [1-5].", ...list(5, (i) => `[${i}] `))).toEqual([]));
  test("a list numbered by Word has no numbers in its text, so we are less sure", () => {
    expect(run("Known [1-5] and new [6].", ...list(5, () => ""))).toEqual(["check: Reference 6 is cited, but the list ends at 5."]);
  });
});

test("an interval is not a citation", () => {
  expect(run("Known [1-5]. The score range [0, 10] and median 7 (IQR [6, 9]) held.", ...list(5))).toEqual([]);
});

test.each([
  "Ages were alike (39 [33–42] years).", "We tried sizes of [5, 256] units.",
])("numbers that are not citations: %s", (text) => expect(run("Known [1-5].", text, ...list(5))).toEqual([]));

test("in round brackets, settings and counts are not citations", () => {
  expect(run("Known (1, 2), shown (3) and told (4, 5). Layers had few neurons (4, 32, 64, 128), in the range (0, 1).", ...list(5))).toEqual([]);
  expect(results(checkReferences, paperOf("Known (1, 2), shown (3) and told (4, 5).", [["Yes", "61.6% (53)"], ["No", "farms (45)"]], ...list(5)))).toEqual([]);
});

test("a missing comma is found", () => {
  expect(run("Known [1-5] and [8]. It improves life [67].", ...list(8))).toEqual([
    "fix: Reference 67 is cited, but the list ends at 8.", "check: References 6 and 7 are in the list but never cited.",
  ]);
});

test("when most of the list cannot be matched, it says so instead of guessing", () => {
  expect(checkReferences(paperOf("Known [1, 2, 3].", ...list(20))).skipped).toBe("We could not match the citations in this paper with its reference list.");
});

test("papers that cite by name are skipped, not called clean", () => {
  const skipped = (...l: string[]) => checkReferences(paperOf(...l)).skipped;
  expect(skipped("Known (Smith, 2020).", ...list(5, () => ""))).toBe("We could not see how this paper cites its references.");
  expect(skipped("Known [1, 2, 3].")).toBe("We could not find a reference list.");
});

describe("in a PDF the list may be read badly", () => {
  const pdf = (body: string, ...refs: string[]) => {
    const paper = buildPaper("pdf", [body, "# References", ...refs].map((t) => (t.startsWith("# ") ? { type: "heading", text: t.slice(2) } : { type: "paragraph", text: t })));
    return results(checkReferences, paper);
  };
  const entry = (i: number) => `${i}. Smith J. Farms, part one. 2020.`;
  test("so a missing one is never a sure result", () => {
    expect(pdf("Known [1, 2], shown [3] and told [4-6].", ...[1, 2, 3, 4, 6].map(entry))).toEqual(["check: Reference 5 is cited, but it is not in the list."]);
  });
  test("and one that is stuck to the entry before it is not missing", () => {
    expect(pdf("Known [1, 2], shown [3] and told [4-6].", entry(1), entry(2), entry(3), `${entry(4)} ${entry(5)}`, entry(6))).toEqual([]);
  });
  test("and when many are missing, we say we could not read the list", () => {
    const paper = buildPaper("pdf", [["paragraph", "Known [1, 2], shown [3] and told [4-12]."], ["heading", "References"], ...[1, 2, 3, 4, 5, 6, 7].map((i) => ["paragraph", entry(i)])].map(([type, text]) => ({ type, text }) as RawItem));
    expect(checkReferences(paper)).toMatchObject({ findings: [], skipped: "We could not read the whole reference list in this PDF. Word gives a better check." });
  });
});

test("a range as IEEE writes it, and words such as scale before a number", () => {
  expect(run("Known [1]–[3], and at scale [4]. It is in range [5].", ...list(5))).toEqual([]);
});

test("a reference that may be cited in a table or the first pages is not called never cited", () => {
  expect(results(checkReferences, paperOf("Known [1-4].", [["Smith =[5]", "3"]], ...list(5)))).toEqual([]);
});

test("one entry on two lines is one entry", () => {
  expect(run("Known [1-5].", "# References", "Smith J. Farms. In:", "Farm Days. 2020.", ...Array.from({ length: 4 }, (_, i) => `Lee K. Paper number ${i}. 2020.`))).toEqual([]);
});

describe("by name and year", () => {
  const entries = ["# References", "Gómez-Ruiz, A., & Lee, K. (2018). Calm cows. Farm J.", "Khan, S. (2019). Loud cows. Farm J.", "Müller, B., Roy, T., & Das, P. (2020). Old cows. Farm J.",
    "Smith, J., & Park, H. (2017). New cows. Farm J.", "van der Berg, L., et al. (2021). Red cows. Farm J.", "World Health Organization. (2020). All cows."];
  const good = "Cows are calm (Gomez-Ruiz & Lee, 2018; see also Müller et al., 2020). Khan (2019) and Smith and Park (2017) agree, as did van der Berg et al. (2021) and others (WHO, 2020). Smith and Park's (2017) view won (Smith & Park, 2017).";
  const names = (text: string, ...more: string[]) => results(checkReferences, paperOf(good, text, ...entries, ...more));

  test("clean when all match", () => {
    expect(names("It was warm (June, 2020). Similarly, Müller & Roy (2020) agree.")).toEqual([]);
    expect(checkReferences(paperOf(good, ...entries)).looked).toBe("We matched 6 references with 6 places where you cite them by name and year.");
  });
  test("another year", () => {
    expect(names("It was so (Smith & Park, 2016).")).toEqual(["check: Smith 2016 is cited, but the list has Smith from 2017."]);
  });
  test("not in the list", () => {
    expect(names("It was so (Novak et al., 2016). Novak et al. (2016) said it.")).toEqual(["check: Novak 2016 is cited, but we could not find Novak in the list."]);
  });
  test("never cited", () => {
    expect(names("It rained.", "Turner, M. (2015). Blue cows. Farm J.")).toEqual(["check: 1 reference in the list seems to be never cited."]);
  });
  test("a word and a year is not always a citation", () => {
    expect(names("We used it (Python, 2020), in the city (Dhaka, 2021), and the Health and Safety Act (2011).")).toEqual([]);
  });
});

test("the first name can come first", () => {
  const people = ["Khan", "Roy", "Das", "Smith", "Park", "Baker"];
  const entries = ["# References", ...people.map((p) => `Lee C. ${p} and Jane Howard. Cows of ${p}. Farm J, 2020.`)];
  const text = people.map((p) => `It works (${p} & Howard, 2020).`).join(" ");
  expect(run(text, ...entries)).toEqual([]);
  expect(run(text, ...entries, "Ana B. Novak. Blue cows. Farm J, 2011.")).toEqual(["check: 1 reference in the list seems to be never cited."]);
});

describe("the same work two times", () => {
  const twoOf = (a: string, b: string) => run("Known [1-4].", "# References", `1. ${a}`, `2. ${b}`, "3. Lee K. Other farms. 2019.", "4. Roy T. More farms. 2018.");
  test.each([
    ["the same title", "Smith J, Lee K. The daily life of calm cows in wet fields. Farm J. 2020;3:1-9.", "Smith J, et al. The Daily Life of Calm Cows in Wet Fields. Farm Journal, 2020."],
    ["the same DOI", "Smith J. Calm cows. 2020. https://doi.org/10.1234/Farm.5501", "J. Smith, Calm cows, 2020, doi: 10.1234/farm.5501."],
  ])("%s", (_, a, b) => expect(twoOf(a, b)).toEqual(["check: References 1 and 2 look like the same work."]));
  test.each([
    ["two parts", "Smith J. The daily life of calm cows in wet fields, part one. Farm J. 2020.", "Smith J. The daily life of calm cows in wet fields, part two. Farm J. 2020."],
    ["the same authors and meeting", "J. Smith, K. Lee, and T. Roy, \"Calm cows,\" in Proceedings of the World Meeting on Farms and Animals, 2020.", "J. Smith, K. Lee, and T. Roy, \"Loud cows,\" in Proceedings of the World Meeting on Farms and Animals, 2020."],
  ])("but not %s", (_, a, b) => expect(twoOf(a, b)).toEqual([]));
});

test("another work with the same DOI has the wrong one", () => {
  expect(run("Known [1-3].", "# References", "1. Smith J. Calm cows. 2020. doi:10.1234/a.1001", "2. Lee K. Loud cows. 1978. doi:10.1234/a.1001", "3. Roy T. Red cows. 2001.")).toEqual(["check: References 1 and 2 have the same DOI."]);
});

test("equation numbers are not citations when the paper cites by name", () => {
  const people = ["Khan", "Roy", "Das", "Smith", "Park", "Novak", "Turner", "Young"];
  const paper = paperOf("We use (1), then (2) and (3). It gives (4), and (5).", people.map((p) => `It works (${p} et al., 2020).`).join(" "), "# References", ...people.map((p) => `${p}, A., et al. (2020). Cows of ${p}. Farm J.`));
  expect(results(checkReferences, paper)).toEqual([]);
  expect(checkReferences(paper).looked).toMatch(/by name and year/);
});

test("a DOI that was cut in two by the end of a line is not compared", () => {
  expect(run("Known [1-3].", "# References", "1. Smith J. Calm cows. 2020. doi:10.1016/j. farm.2020.1", "2. Lee K. Loud cows. 1978. doi:10.1016/j. farm.1978.3", "3. Roy T. Red cows. 2001.")).toEqual([]);
});
