// @vitest-environment jsdom
// Runs every check on papers anywhere on this computer and prints every result, to be read by hand.
//   LIST=file.txt has one path on each line. PART=1/4 does a quarter. DUMP=folder writes what was read.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename } from "node:path";
import { test } from "vitest";
import { runChecks } from "@/lib/checks";
import { readPaper } from "@/lib/readers";

const [part, parts] = (process.env.PART ?? "1/1").split("/").map(Number);
const files = readFileSync(process.env.LIST ?? "tests/papers/real/own.txt", "utf8").split(/\r?\n/).filter(Boolean).filter((_, i) => i % parts === part - 1);

test("papers from a list", async () => {
  for (const path of files) {
    const out: string[] = [`\n===== ${path.split("/").slice(-3).join("/")}`];
    try {
      const paper = await readPaper(new File([new Uint8Array(readFileSync(path))], basename(path)));
      const report = runChecks(paper);
      out.push(`fix ${report.fix}, check ${report.check}, clean ${report.clean} | ${report.notices.join(" ")}`);
      for (const r of report.results) {
        out.push(`- ${r.check}: ${r.skipped ? `SKIPPED ${r.skipped}` : r.looked}`);
        for (const f of r.findings) {
          out.push(`    ${f.level.toUpperCase()} ${f.message}`);
          for (const q of f.quotes.slice(0, 12)) out.push(`        [${q.place.section.slice(0, 40)} p${q.place.page ?? "-"}] ${q.text.slice(Math.max(0, q.start - 90), q.start)}>>${q.text.slice(q.start, q.end).slice(0, 120)}<<${q.text.slice(q.end, q.end + 70)}`);
        }
      }
      if (process.env.DUMP) {
        mkdirSync(process.env.DUMP, { recursive: true });
        writeFileSync(`${process.env.DUMP}/${path.split("/").slice(-3).join("__")}.txt`, paper.blocks.map((x) => `[${x.part} ${x.kind} p${x.place.page ?? "-"}] ${x.text}`).join("\n") + "\n\nTABLES\n" + paper.tables.map((x) => `${x.label} (${x.part}) p${x.place.page ?? "-"}\n${x.rows.map((r) => r.join(" | ")).join("\n")}`).join("\n\n"));
      }
    } catch (e) {
      out.push(`COULD NOT READ: ${e instanceof Error ? `${e.message} (${e.cause})` : e}`);
    }
    console.log(out.join("\n"));
  }
}, 600_000);
