import { expect, test } from "vitest";
import { asRaised } from "./raised";

test.each([
  ["It was known", "12", " [12]"], ["as shown by Smith", "3,4", " [3,4]"], ["in 2019", "12", " [12]"], ["vitamin", "5-7", " [5-7]"],
  ["in 5 m", "2", "^2"], ["p < 10", "−22", "^−22"], ["p < 10−", "22", "^22"], ["about 3 × 10", "12", "^12"],
  ["vitals X ∈ R", "802", "^802"], ["vitals X ∈ R^802×", "8", "^8"], ["X ∈ R^802", "8", "^8"], ["records D = {(x, y)}", "802", "^802"],
  ["the authors", "a", "a"],
])("%s + raised %s", (before, raised, out) => expect(asRaised(before, raised)).toBe(out));
