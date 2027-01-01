import { expect, test } from "vitest";
import { SITE_NAME, TAGLINE } from "@/lib/site";

test("the site has its agreed name and tagline", () => {
  expect(SITE_NAME).toBe("Before Reviewer 2");
  expect(TAGLINE).toBe("Catch the slips before Reviewer 2 does.");
});
