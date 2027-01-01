// @vitest-environment jsdom
// How many results does a whole paper get, and how long does it take?  SET=final for the kept papers
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { test } from "vitest";
import { runChecks } from "@/lib/checks";
import { buildPaper } from "@/lib/paper";
import { readDocx } from "@/lib/readers/docx";

test("whole report", async () => {
  for (const dir of ["tune", "final", "word"].map((s) => `tests/papers/real/${s}/`).filter(existsSync)) {
    const rows: { fix: number; check: number; skipped: number; ms: number }[] = [];
    for (const file of readdirSync(dir).filter((f) => /\.(json|docx)$/.test(f))) {
      const data = new Uint8Array(readFileSync(dir + file));
      const start = performance.now();
      const paper = file.endsWith(".docx") ? await readDocx(data.buffer) : buildPaper("docx", JSON.parse(new TextDecoder().decode(data)).items);
      const r = runChecks(paper);
      rows.push({ fix: r.fix, check: r.check, skipped: r.results.filter((x) => x.skipped).length, ms: performance.now() - start });
    }
    const mean = (f: (r: (typeof rows)[0]) => number) => (rows.reduce((a, r) => a + f(r), 0) / rows.length).toFixed(2);
    console.log(`${dir} ${rows.length} papers | per paper: ${mean((r) => r.fix)} fix, ${mean((r) => r.check)} check, ${mean((r) => r.skipped)} skipped | no results at all: ${rows.filter((r) => r.fix + r.check === 0).length} | most results: ${Math.max(...rows.map((r) => r.fix + r.check))} | slowest ${Math.max(...rows.map((r) => r.ms)).toFixed(0)} ms`);
  }
}, 110_000);
