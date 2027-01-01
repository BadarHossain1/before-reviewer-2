import { expect, test } from "vitest";
import { CHECKS, runChecks } from "./index";
import { paperOf } from "./testing";

const english = "The farms were studied by us in the north, and we saw that it was good for all of them. ".repeat(8);

test("runs every check and counts them", () => {
  const report = runChecks(paperOf("# Abstract", "We saw 412 farms.", "# Results", english, "We saw Table ?? and 45/120 (35.7%)."));
  expect(report.results.map((r) => r.check)).toEqual([
    "abstract-numbers", "percentages", "statistics", "figures-tables", "references", "broken-links", "chatbot-text", "leftover-notes", "repeated-words", "short-forms",
  ]);
  expect([report.fix, report.check, report.clean]).toEqual([2, 1, 6]); // references are skipped
  expect(report.notices).toEqual([]);
});

test("every check that ran says what it looked at", () => {
  for (const r of runChecks(paperOf("# Abstract", "We saw 412 farms.", "# Results", "Yes [1]."  )).results) expect(r.looked ?? r.skipped).toMatch(/\w+.*\.$/);
});

test("one check that breaks does not stop the others", () => {
  const report = runChecks(paperOf(english), { ...CHECKS, "broken-links": () => { throw new Error("oops"); } });
  expect(report.results.find((r) => r.check === "broken-links")).toEqual({ check: "broken-links", findings: [], skipped: "This check could not run on this paper." });
  expect(report.results).toHaveLength(10);
});

test("a paper in another language gets a notice", () => {
  const french = "Les fermes ont été étudiées dans le nord et nous avons vu que cela était bon pour toutes les personnes. ".repeat(8);
  expect(runChecks(paperOf(french)).notices).toEqual(["This tool is made for papers in English."]);
});
