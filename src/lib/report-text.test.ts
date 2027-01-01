import { expect, test } from "vitest";
import type { Finding } from "@/lib/checks/types";
import { reportText } from "./report-text";

const finding: Finding = {
  check: "abstract-numbers", level: "check", message: "The abstract says 84.2%.", why: "Table 1 has 82.4%.",
  quotes: [{ text: "We saw 84.2% of them.", start: 7, end: 12, place: { section: "Abstract", page: 1 } }],
};

test("fixes come first, with the place and the words", () => {
  const text = reportText([finding, { ...finding, level: "fix", message: "Table 3 is missing.", quotes: [] }]);
  expect(text).toBe([
    "Last Look: 1 to fix, 1 to check", "",
    "1. FIX: Table 3 is missing.", "   Table 1 has 82.4%.", "",
    "2. CHECK: The abstract says 84.2%.", "   Table 1 has 82.4%.", '   Abstract, page 1: "We saw 84.2% of them."', "",
    "Checked with Last Look by Before Reviewer 2. It looks for eight kinds of slips and can miss things.",
  ].join("\n"));
});
test("nothing found", () => expect(reportText([])).toMatch(/^Last Look: no slips found/));
