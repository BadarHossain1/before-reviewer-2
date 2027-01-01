import { expect, test } from "vitest";
import { CHECK_NAMES, GROUPS } from "./check-names";

test("the home page shows every check once", () => {
  expect(GROUPS.flatMap((g) => g.checks).sort()).toEqual(Object.keys(CHECK_NAMES).sort());
});
