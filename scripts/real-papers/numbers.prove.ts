// Runs the abstract number check on real papers.
//   npm run prove              uses the "tune" papers
//   SET=final npm run prove    uses the papers kept for the last score
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { test } from "vitest";
import { compare, LIMITS, matters } from "@/lib/checks/abstract-numbers";
import { bodyNumbers, makeScorer } from "@/lib/checks/body-numbers";
import { findNumbers, type NumberToken } from "@/lib/numbers";
import { buildPaper, type Block, type RawItem } from "@/lib/paper";

interface Saved { id: string; title: string; field: string; items: RawItem[] }
const DIR = `tests/papers/real/${process.env.SET ?? "tune"}/`;
const papers = readdirSync(DIR).filter((f) => f.endsWith(".json")).map((f) => {
  const saved: Saved = JSON.parse(readFileSync(DIR + f, "utf8"));
  const paper = buildPaper("docx", saved.items);
  const seen = bodyNumbers(paper);
  const score = makeScorer(seen);
  const abstract = paper.blocks.filter((b) => b.part === "abstract");
  return { ...saved, abstract, seen, run: (blocks: Block[]) => compare(blocks, seen, score) };
});

let state = 7; // a fixed start, so every run plants the same slips
const random = (n: number) => (state = (state * 48271) % 2147483647) % n;

/** typing: two digits swapped. digit: one digit changed. old: a different number, as if never updated. */
const KINDS = {
  typing(d: string[]) {
    for (let i = 0; i + 1 < d.length; i++) if (d[i] !== d[i + 1] && !(i === 0 && d[1] === "0")) return d.with(i, d[i + 1]).with(i + 1, d[i]);
  },
  digit(d: string[]) {
    const i = random(d.length);
    const next = String((Number(d[i]) + 1 + random(8)) % 10);
    return i === 0 && next === "0" ? undefined : d.with(i, next);
  },
  old: (d: string[]) => d.map((c, i) => (i === 0 ? String(1 + random(9)) : c === "0" ? c : String(random(10)))),
};

function plant(n: NumberToken, kind: keyof typeof KINDS): string | undefined {
  const digits = [...n.raw].filter((c) => /\d/.test(c));
  const changed = KINDS[kind](digits);
  if (!changed || changed.join("") === digits.join("")) return undefined;
  let i = 0;
  return n.raw.replace(/\d/g, () => changed[i++]);
}

const planted = papers.flatMap((paper) => {
  const already = paper.run(paper.abstract).map((f) => f.quotes[0]);
  const numbers = paper.abstract.flatMap((block, at) =>
    findNumbers(block.text)
      .filter((n) => matters(n, block.text) && n.raw.replace(/\D/g, "").length >= 2)
      .filter((n) => !already.some((q) => q.text === block.text && q.text.slice(q.start, q.end) === n.raw))
      .map((n) => ({ n, block, at })),
  );
  const every = Math.ceil(numbers.length / 8);
  return numbers.filter((_, i) => i % every === 0).flatMap(({ n, block, at }) =>
    (Object.keys(KINDS) as (keyof typeof KINDS)[]).flatMap((kind) => {
      const bad = plant(n, kind);
      if (!bad) return [];
      const text = block.text.slice(0, n.start) + bad + block.text.slice(n.end);
      const back = findNumbers(text).find((m) => m.start === n.start);
      if (!back || !matters(back, text)) return []; // the slip made it a year, or similar
      return [{ paper, kind, n, bad, blocks: paper.abstract.with(at, { ...block, text }) }];
    }),
  );
});

test.runIf(process.env.MISSES)("show missed slips", () => {
  let shown = 0;
  planted.forEach(({ paper, kind, n, bad, blocks }, i) => {
    if (i % 2 || shown >= 32 || paper.run(blocks).some((f) => f.message.startsWith(`The abstract says ${bad.trim()}.`))) return;
    const block = blocks.find((b, k) => b.text !== paper.abstract[k].text)!;
    const at = block.text.indexOf(bad);
    const hits = paper.seen.filter((s) => Math.abs(s.value - Number(bad.replace(/[^\d.]/g, ""))) < 1e-9).slice(0, 2);
    const truth = paper.seen.filter((s) => s.digits === n.raw.replace(/\D/g, "")).length;
    shown++;
    console.log(`${kind} ${n.raw} -> ${bad} (true one appears ${truth}x): ...${block.text.slice(Math.max(0, at - 60), at + 20)}`);
    for (const h of hits) console.log(`      hidden by ${h.where}: ${h.text.slice(Math.max(0, h.start - 50), h.end + 20)}`);
  });
});

const pct = (a: number, b: number) => `${((100 * a) / b).toFixed(0)}%`.padStart(4);

test("score", () => {
  // To compare settings (floor,short,least,lead,digitLead,show): TRY="4,2,5,3,6,3 2,2,5,3,6,3" npm run prove
  const names = ["floor", "short", "least", "lead", "digitLead", "show"] as const;
  const settings = process.env.TRY?.split(" ").map((x) => x.split(",").map(Number)) ?? [names.map((k) => LIMITS[k])];
  console.log(`${papers.length} papers, ${planted.length} planted slips`);
  console.log("floor,short,least,lead,digitLead,show | results per paper, with a look-alike | caught: typing digit  old | 2 digits  3+ digits | right number shown");
  for (const setting of settings) {
    names.forEach((k, i) => (LIMITS[k] = setting[i]));
    const findings = papers.flatMap((p) => p.run(p.abstract));
    const by: Record<string, [number, number]> = {};
    const count = (key: string, hit: boolean) => { const c = (by[key] ??= [0, 0]); c[1]++; if (hit) c[0]++; };
    for (const { paper, kind, n, bad, blocks } of planted) {
      const hit = paper.run(blocks).find((f) => f.message.startsWith(`The abstract says ${bad.trim()}.`));
      const digits = (s: string) => s.replace(/\D/g, "");
      count(kind, !!hit);
      count(digits(n.raw).length === 2 ? "short" : "long", !!hit);
      const q = hit?.quotes[1];
      if (kind !== "old") count("right", !!q && digits(q.text.slice(q.start, q.end)) === digits(n.raw));
    }
    const perPaper = (n: number) => (n / papers.length).toFixed(2);
    console.log(
      `SET ${setting.join(",").padEnd(12)} | ${perPaper(findings.length)}  ${perPaper(findings.filter((f) => f.quotes[1]).length)} |         ${pct(...by.typing)}  ${pct(...by.digit)} ${pct(...by.old)} | ${pct(...by.short).padStart(8)}  ${pct(...by.long).padStart(9)} | ${pct(...by.right)}`,
    );
  }
});

test("write every finding to a file, to read by hand", () => {
  const lines = papers.flatMap((p) => [
    `\n## ${p.id} ${p.field}: ${p.title}`,
    ...p.run(p.abstract).flatMap((f) => [
      `- ${f.message}`,
      ...f.quotes.map((q) => `    ${q.text.slice(Math.max(0, q.start - 110), q.start)}>>${q.text.slice(q.start, q.end)}<<${q.text.slice(q.end, q.end + 70)}`),
    ]),
  ]);
  writeFileSync(DIR + "findings.txt", lines.join("\n"));
});
