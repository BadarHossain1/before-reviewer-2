// @vitest-environment jsdom
// Runs the other checks on real papers and prints every result, to read by hand.
//   ONLY=percentages,references npm run prove -- checks     SET=final for the kept papers
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { test } from "vitest";
import * as all from "@/lib/checks";
import type { Check, CheckId } from "@/lib/checks/types";
import { buildPaper, type Paper } from "@/lib/paper";
import { readDocx } from "@/lib/readers/docx";

const SET = process.env.SET ?? "tune";
const only = process.env.ONLY?.split(",");
const max = Number(process.env.MAX ?? 40);

test("every result on real papers", async () => {
  const papers: [string, Paper][] = [];
  for (const dir of [`tests/papers/real/${SET}/`, ...(SET === "tune" ? ["tests/papers/real/word/"] : [])].filter(existsSync)) {
    for (const file of readdirSync(dir)) {
      const data = new Uint8Array(readFileSync(dir + file));
      if (file.endsWith(".json")) papers.push([file, buildPaper("docx", JSON.parse(new TextDecoder().decode(data)).items)]);
      if (file.endsWith(".docx")) papers.push([file, await readDocx(data.buffer)]);
    }
  }
  for (const [id, check] of Object.entries(all.CHECKS) as [CheckId, Check][]) {
    if (only ? !only.includes(id) : id === "abstract-numbers") continue;
    const found = papers.map(([file, paper]) => [file, check(paper)] as const);
    const fixes = found.flatMap(([, r]) => r.findings.filter((f) => f.level === "fix")).length;
    const checks = found.flatMap(([, r]) => r.findings.filter((f) => f.level === "check")).length;
    console.log(`\n## ${id}: ${papers.length} papers, ${found.filter(([, r]) => r.skipped).length} skipped, ${fixes} fix, ${checks} check, ${found.filter(([, r]) => r.findings.length).length} papers with results. First: ${found.find(([, r]) => r.looked)?.[1].looked}`);
    let shown = 0;
    for (const [file, { findings }] of found) {
      for (const f of findings) {
        if (shown++ >= max) break;
        const q = f.quotes[0];
        console.log(`- ${file.replace(/\.\w+$/, "")} ${f.level}: ${f.message}${q ? `  <<${q.text.slice(Math.max(0, q.start - 50), q.end + 50)}>>` : ""}`);
      }
    }
  }
}, 110_000);
