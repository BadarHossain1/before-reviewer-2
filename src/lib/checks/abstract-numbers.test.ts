import { describe, expect, test } from "vitest";
import { buildPaper, type RawItem } from "@/lib/paper";
import { checkAbstractNumbers } from "@/lib/checks/abstract-numbers";

function run(abstract: string, body: string, rows?: string[][]) {
  const items: RawItem[] = [
    { type: "heading", text: "Abstract" }, { type: "paragraph", text: abstract },
    { type: "heading", text: "Results" }, { type: "paragraph", text: body },
  ];
  if (rows) items.push({ type: "paragraph", text: "Table 2. Accuracy of each model" }, { type: "table", rows });
  return checkAbstractNumbers(buildPaper("docx", items));
}

test("a swapped number is found, and both places are shown", () => {
  const { findings } = run("Our model reached an accuracy of 84.2%.", "It did well.", [["Model", "Accuracy"], ["Ours", "82.4"]]);
  expect(findings).toHaveLength(1);
  expect(findings[0].level).toBe("check");
  expect(findings[0].message).toBe("The abstract says 84.2%. We could not find it again. Table 2 has 82.4.");
  expect(findings[0].quotes.map((q) => q.text.slice(q.start, q.end))).toEqual(["84.2%", "82.4"]);
});

test("a number with nothing like it still gets a result", () => {
  const { findings } = run("We studied 412 farms.", "We visited farms.");
  expect(findings.map((f) => f.message)).toEqual(["The abstract says 412. We could not find it again."]);
});

test("the same missing number is only shown once", () => {
  expect(run("Of 412 farms, 412 replied.", "None.").findings).toHaveLength(1);
});

describe("clean when the number is really there", () => {
  test.each([
    ["the same", "It was 84.2%.", "It was 84.2%."],
    ["rounded in the abstract", "It was 84%.", "It was 84.2%."],
    ["rounded in the body", "It was 84.2%.", "It was 84%."],
    ["written as a fraction", "It was 84.2%.", "It was 0.842."],
    ["written as a percentage", "It was 0.842.", "It was 84.2%."],
    ["given as counts", "It was 37.5%.", "It was 45/120."],
    ["given as counts in words", "It was 37.5%.", "It was 45 of 120 farms."],
    ["a big number made short", "We used 1.2 million posts.", "We used 1,214,332 posts."],
    ["rounded with a word", "We used about 1,200 posts.", "We used 1,214 posts."],
    ["written in words", "We had 12 farms.", "We had twelve farms."],
  ])("%s", (_, abstract, body) => expect(run(abstract, body).findings).toEqual([]));
});

test.each([
  "In 2023 we began.", "As in Figure 31 and Section 42.", "The 95% CI was wide.", "It was clear (p < 0.05).",
  "We had 2 groups of 5.", "See [14].", "It began on 12 March.", "Patients with COVID-19 came.",
])("ignored: %s", (abstract) => expect(run(abstract, "Nothing here.").findings).toEqual([]));

test("the message says when a number may be calculated", () => {
  const { findings } = run("It improved by 3.1 points.", "Nothing here.");
  expect(findings[0].message).toBe("The abstract says 3.1. We could not find it again. It may be calculated from other numbers.");
});

describe("the same number about something else", () => {
  // A longer paper, so that shared words and numbers mean something.
  const filler = Array.from({ length: 40 }, (_, i): RawItem => ({
    type: "paragraph", text: `Topic${String.fromCharCode(97 + (i % 26))}x notes were kept for plot ${300 + i}.`,
  }));
  const long = (abstract: string, ...body: string[]) =>
    checkAbstractNumbers(buildPaper("docx", [
      { type: "heading", text: "Abstract" }, { type: "paragraph", text: abstract },
      { type: "heading", text: "Results" }, ...body.map((text): RawItem => ({ type: "paragraph", text })), ...filler,
    ])).findings.map((f) => f.message);
  const claim = "Accuracy of the sensor was 84.2% among 412 farms.";

  test("a less exact number counts if it is about the same thing", () => {
    expect(long(claim, "Accuracy of the sensor was 84% among 412 farms.")).toEqual([]);
    expect(long(claim, "We visited 412 farms.", "Rain fell on 84% of days.")).toEqual(["The abstract says 84.2%. We could not find it again."]);
  });
  test("a percentage is not hidden by a plain number", () => {
    expect(long("Relapse was seen in 40% of dogs.", "Owners were at least 40 years old.")).toHaveLength(1);
  });
  test("a main value is not hidden by the end of an interval", () => {
    expect(long("Sensitivity reached 0.97 overall.", "Mean weight ratio was 0.91 (0.85-0.97)."))
      .toEqual(["The abstract says 0.97. It appears again, but it seems to be about something else."]);
  });
  test("a short number found only elsewhere is reported, with its look-alike", () => {
    const body = ["Accuracy of the sensor was 84% among 412 farms.", "Rain fell on 48% of days."];
    expect(long("Accuracy of the sensor was 48% among 412 farms.", ...body))
      .toEqual(['The abstract says 48%. It appears again, but it seems to be about something else. "Results" has 84%.']);
  });
  test("without a look-alike beside it, a number that is in the paper is not reported", () => {
    expect(long("The model needs 28 MB in total.", "Rain fell on 28 days.")).toEqual([]);
    expect(long("A 10.3-17.1 point gap remains.", "Rain fell for 10.3 hours and 17.1 hours.")).toEqual([]);
  });
  test("a long number is found wherever it is, unless a swapped one fits much better", () => {
    expect(long("Accuracy of the sensor was 82.4%.", "Rain fell on 82.4% of days.")).toEqual([]);
    expect(long(claim.replace("84.2", "82.4"), "Accuracy of the sensor was 84.2% among 412 farms.", "Rain fell on 82.4% of days."))
      .toEqual(['The abstract says 82.4%. In a similar place, "Results" has 84.2%.']);
  });
  test("a number with one different digit in the same kind of place is not enough by itself", () => {
    const body = ["Accuracy of the sensor was 84.2% among 412 farms.", "The sensor cost was 84.7% of the 412 dollar budget."];
    expect(long(claim, ...body)).toEqual([]);
  });
  test("reference numbers in round brackets do not count", () => {
    const cites = "This is known (1, 2) and was shown before (3-5), also in cattle (33).";
    expect(long("We studied 33 adult goats with fever.", cites)).toHaveLength(1);
    expect(long("We studied 33 adult goats with fever.", "Fever was seen in adult goats (33).")).toEqual([]);
  });
});

test("it says what it compared", () => {
  const paper = buildPaper("docx", [
    { type: "heading", text: "Abstract" }, { type: "paragraph", text: "Of 412 farms, 84.2% replied in 2023." },
    { type: "heading", text: "Results" }, { type: "paragraph", text: "We saw 412 farms, and 84.2% or 347 replied." },
  ]);
  expect(checkAbstractNumbers(paper).looked).toBe("We compared 2 numbers in your abstract with 3 numbers in your paper.");
});

test("a paper with no abstract is skipped, not called clean", () => {
  const paper = buildPaper("docx", [{ type: "paragraph", text: "Just 84.2% text." }]);
  expect(checkAbstractNumbers(paper)).toEqual({
    check: "abstract-numbers", findings: [], skipped: "We could not find an abstract.",
  });
});
