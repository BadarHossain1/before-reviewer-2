// How long does each check take on the slowest papers?  PART=1/2 does a half.
import { readdirSync, readFileSync } from "node:fs";
import { test } from "vitest";
import { CHECKS } from "@/lib/checks";
import { buildPaper } from "@/lib/paper";

const [part, parts] = (process.env.PART ?? "1/1").split("/").map(Number);
test("time each check", () => {
  for (const dir of ["tests/papers/real/tune/", "tests/papers/real/final/"]) {
    for (const file of readdirSync(dir).filter((f) => f.endsWith(".json")).filter((_, i) => i % parts === part - 1)) {
      const read = performance.now();
      const paper = buildPaper("docx", JSON.parse(readFileSync(dir + file, "utf8")).items);
      const times = { read: performance.now() - read, ...Object.fromEntries(Object.entries(CHECKS).map(([id, check]) => { const start = performance.now(); check(paper); return [id, performance.now() - start]; })) };
      const slow = Object.entries(times).filter(([, ms]) => ms > 300);
      if (slow.length > 0) console.log(file, slow.map(([id, ms]) => `${id} ${Math.round(ms)} ms`).join(", "));
    }
  }
}, 300_000);
