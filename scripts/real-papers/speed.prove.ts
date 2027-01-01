import { readdirSync, readFileSync } from "node:fs";
import { test } from "vitest";
import { bodyNumbers, makeScorer } from "@/lib/checks/body-numbers";
import { compare } from "@/lib/checks/abstract-numbers";
import { findNumbers } from "@/lib/numbers";
import { buildPaper } from "@/lib/paper";
const DIR = "tests/papers/real/tune/";
test("time each step", () => {
  const t: Record<string, number> = {};
  let slowest = 0;
  const time = <T,>(k: string, f: () => T) => { const s = performance.now(); const r = f(); t[k] = (t[k] ?? 0) + performance.now() - s; return r; };
  const files = readdirSync(DIR).filter((f) => f.endsWith(".json")).slice(0, 30);
  for (const f of files) {
    const items = JSON.parse(readFileSync(DIR + f, "utf8")).items;
    const all = performance.now();
    const paper = time("buildPaper", () => buildPaper("docx", items));
    time("findNumbers on all text, once", () => paper.blocks.forEach((b) => findNumbers(b.text)));
    const seen = time("bodyNumbers", () => bodyNumbers(paper));
    const score = time("makeScorer", () => makeScorer(seen));
    time("compare", () => compare(paper.blocks.filter((b) => b.part === "abstract"), seen, score));
    slowest = Math.max(slowest, performance.now() - all);
  }
  for (const [k, v] of Object.entries(t)) console.log(`${(v / files.length).toFixed(1).padStart(8)} ms per paper  ${k}`);
  console.log(`${slowest.toFixed(0).padStart(8)} ms for the slowest paper`);
});
