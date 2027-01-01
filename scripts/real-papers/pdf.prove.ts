// @vitest-environment jsdom
// Reads the published PDF of each paper and compares it with the same paper's known text.
//   SET=final uses the other papers. PART=1/4 does a quarter, so four can run side by side. SHOW=1 prints every result.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { test } from "vitest";
import { runChecks } from "@/lib/checks";
import { checkAbstractNumbers, matters } from "@/lib/checks/abstract-numbers";
import { checkFiguresTables } from "@/lib/checks/figures-tables";
import { checkPercentages } from "@/lib/checks/percentages";
import { checkReferences } from "@/lib/checks/references";
import type { Check } from "@/lib/checks/types";
import { findNumbers } from "@/lib/numbers";
import { buildPaper, type Block, type Paper, type RawItem } from "@/lib/paper";
import { readPdf } from "@/lib/readers/pdf";

const SET = process.env.SET ?? "tune";
const DIR = `tests/papers/real/${SET}`;
const [part, parts] = (process.env.PART ?? "1/1").split("/").map(Number);
const files = readdirSync(`${DIR}-pdf`).filter((f) => f.endsWith(".pdf") && existsSync(`${DIR}/${f.replace(".pdf", ".json")}`)).filter((_, i) => i % parts === part - 1);

const wordsOf = (paper: Paper, where: string) => paper.blocks.filter((b) => b.part === where && b.kind !== "heading").map((b) => b.text).join(" ").toLowerCase().match(/[\p{L}\d.]+/gu) ?? [];
/** How much of `a` is also in `b`, counting repeats. */
function share(a: string[], b: string[]): number {
  const left = new Map<string, number>();
  for (const w of b) left.set(w, (left.get(w) ?? 0) + 1);
  const hit = a.filter((w) => { const n = left.get(w) ?? 0; left.set(w, n - 1); return n > 0; }).length;
  return a.length ? hit / a.length : 1;
}
const numbers = (paper: Paper) => [...new Set([...paper.blocks.filter((b) => b.part !== "references").map((b) => b.text), ...paper.tables.flatMap((t) => t.rows.flat())].join(" ").match(/\d[\d.,]*\d/g) ?? [])].filter((n) => n.replace(/\D/g, "").length >= 3);
const pct = (n: number) => `${Math.round(n * 100)}%`;

// ---------- The same slip, planted in the known text and in the PDF's text ----------

const edit = (paper: Paper, change: (b: Block) => Block | undefined): Paper => ({ ...paper, blocks: paper.blocks.flatMap((b) => change(b) ?? []) });
const messages = (paper: Paper, check: string) => BY_NAME[check](paper).findings.map((f) => f.message);
const BY_NAME: Record<string, Check> = { number: checkAbstractNumbers, percent: checkPercentages, figure: checkFiguresTables, reference: checkReferences };

/** Swap the last two different digits. */
function typo(raw: string): string | undefined {
  const at = [...raw].map((c, i) => (/\d/.test(c) ? i : -1)).filter((i) => i >= 0);
  for (let k = at.length - 1; k > 0; k--) {
    const [i, j] = [at[k - 1], at[k]];
    if (raw[i] !== raw[j] && !(k === 1 && raw[j] === "0")) return [...raw].with(i, raw[j]).with(j, raw[i]).join("");
  }
}

/** Every slip is one change that fits both texts. `has` says if the results show it. */
function slips(source: Paper): { check: string; change: (b: Block) => Block | undefined; has: (m: string) => boolean }[] {
  const out: ReturnType<typeof slips> = [];
  const inText = (part: string, from: string, to: string) => (b: Block) => (b.part === part && b.text.includes(from) ? { ...b, text: b.text.replace(from, to) } : b);
  const near = (text: string, start: number, end: number) => text.slice(text.lastIndexOf(" ", start - 2) + 1, end);
  const abstract = source.blocks.filter((b) => b.part === "abstract");
  const numbers = abstract.flatMap((b) => findNumbers(b.text).filter((n) => matters(n, b.text) && n.raw.replace(/\D/g, "").length >= 2).map((n) => ({ n, b })));
  for (const { n, b } of numbers.filter((_, i) => i % Math.ceil(numbers.length / 6) === 0)) {
    const bad = typo(n.raw);
    if (bad) out.push({ check: "number", change: inText("abstract", near(b.text, n.start, n.end), near(b.text, n.start, n.start) + bad), has: (m) => m.startsWith(`The abstract says ${bad.trim()}.`) });
  }
  const shares = source.blocks.filter((b) => b.part === "body").flatMap((b) => [...b.text.matchAll(/(\d+)\/(\d+)[ ;,(]+(\d+\.\d)%/g)]).filter((m) => Math.abs((Number(m[1]) / Number(m[2])) * 100 - Number(m[3])) < 0.06);
  for (const m of shares.slice(0, 4)) {
    const bad = (Number(m[3]) + (Number(m[3]) > 50 ? -9.3 : 9.3)).toFixed(1);
    out.push({ check: "percent", change: inText("body", m[0], m[0].replace(m[3], bad)), has: (t) => t.includes(`not ${bad}%`) });
  }
  for (const label of source.blocks.filter((b) => b.kind === "caption").map((b) => /^(fig|table)[a-z]*\.?\s*(\d+)/i.exec(b.text)).slice(0, 4)) {
    if (!label) continue;
    const isIt = new RegExp(`^${label[1]}[a-z]*\\.?\\s*${label[2]}\\b`, "i");
    out.push({ check: "figure", change: (b) => (b.kind === "caption" && isIt.test(b.text) ? undefined : b), has: (t) => t.startsWith(`${/^t/i.test(label[1]) ? "Table" : "Figure"} ${label[2]} is mentioned`) });
  }
  const entries = source.blocks.filter((b) => b.part === "references" && b.kind === "paragraph").length;
  for (const n of [3, Math.round(entries / 2), entries - 2].filter((k) => k > 2)) {
    const isIt = new RegExp(`^\\[?${n}[\\].)\\s]`);
    out.push({ check: "reference", change: (b) => (b.part === "references" && isIt.test(b.text) ? undefined : b), has: (t) => t.startsWith(`Reference ${n} is cited`) });
  }
  return out;
}

test("published PDFs", async () => {
  const rows: string[] = [];
  const score: Record<string, [known: number, pdf: number]> = {};
  for (const file of files) {
    const source = buildPaper("docx", JSON.parse(readFileSync(`${DIR}/${file.replace(".pdf", ".json")}`, "utf8")).items as RawItem[]);
    const t = performance.now();
    let pdf: Paper;
    try {
      pdf = await readPdf(new Uint8Array(readFileSync(`${DIR}-pdf/${file}`)).buffer);
    } catch (e) {
      rows.push(`${file} | FAILED ${e instanceof Error ? `${e.message} ${e.cause}` : e}`);
      continue;
    }
    const read = performance.now() - t;
    const report = runChecks(pdf);
    const before = runChecks(source);
    const [a, b] = [wordsOf(source, "abstract"), wordsOf(pdf, "abstract")];
    const refs = (p: Paper) => p.blocks.filter((x) => x.part === "references" && x.kind === "paragraph").length;
    rows.push([
      file.replace(".pdf", ""), `${Math.round(read)}+${Math.round(performance.now() - t - read)} ms`,
      `abstract ${pct(share(a, b))} ${pct(share(b, a))}`, `body ${pct(share(wordsOf(source, "body"), wordsOf(pdf, "body")))}`,
      `numbers ${pct(share(numbers(source), numbers(pdf)))}`, `refs ${refs(source)} ${refs(pdf)}`, `tables ${source.tables.length} ${pdf.tables.length}`,
      `fix ${before.fix} ${report.fix}`, `check ${before.check} ${report.check}`,
    ].join(" | "));
    for (const { check, change, has } of slips(source)) {
      const shows = (p: Paper) => messages(edit(p, change), check).some(has) && !messages(p, check).some(has);
      if (!shows(source)) continue; // not found in the known text either
      score[check] ??= [0, 0];
      score[check][0]++;
      if (shows(pdf)) score[check][1]++;
      else if (process.env.MISSES) rows.push(`    missed ${check}`);
    }
    if (process.env.SHOW) for (const r of report.results) for (const f of r.findings) rows.push(`    ${f.level} ${f.check}: ${f.message} :: ${f.quotes.map((q) => q.text.slice(Math.max(0, q.start - 50), q.end + 40)).join(" // ").slice(0, 260)}`);
    if (process.env.DUMP) {
      mkdirSync(process.env.DUMP, { recursive: true });
      writeFileSync(`${process.env.DUMP}/${file}.txt`, pdf.blocks.map((x) => `[${x.part} ${x.kind} p${x.place.page}] ${x.text}`).join("\n") + "\n\nTABLES\n" + pdf.tables.map((x) => `${x.label} p${x.place.page}\n${x.rows.map((r) => r.join(" | ")).join("\n")}`).join("\n\n"));
    }
  }
  console.log(rows.join("\n"));
  console.log(`SLIPS ${JSON.stringify(score)}`);
}, 600_000);
