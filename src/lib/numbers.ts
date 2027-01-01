export interface NumberToken {
  raw: string;
  value: number;
  /** Size of the last digit: 84.2 has step 0.1, and 1.2 million has step 100,000. */
  step: number;
  percent: boolean;
  /** One end of a range, such as either number in "0.89-0.96". */
  range: boolean;
  start: number;
  end: number;
}

const NUMBER = /\d{1,3}(?:[, ]\d{3})+(?!\d)(?:\.\d+)?|\d+(?:\.\d+)?|\.\d+/g;
const UNIT = /^(mg|kg|g|mL|ml|L|l|cm|mm|m|km|h|hr|hrs|min|s|ms|nm|µm|μm|GB|MB|Hz|kHz|MHz|x|k)(?![\p{L}\d])/u;
const POWER_OF_TEN = /[×x*]\s*10\s*[-^]?\s*\d+/g;
const CITATION = /\[[\d\s,;-]+\]/g;
const IDENTIFIER = /\S*(?:https?:|www\.|doi|\b10\.\d{4,}\/|@)\S*/gi;
const SCALE: Record<string, number> = { thousand: 1e3, million: 1e6, billion: 1e9 };

/** Swap look-alike characters for plain ones. The length never changes, so positions stay right. */
export function plain(text: string): string {
  return text
    .replace(/[\u2010-\u2015\u2212\uFE63\uFF0D]/g, "-")
    .replace(/[\u00A0\u2000-\u200A\u202F\u205F]/g, " ")
    .replace(/\u00C2(?=[\u00A0 ])/g, " ") // a space that was broken when the file was converted
    .replace(/(?<=\d)[\u00B7\u2219](?=\d)/g, ".");
}

/** Find the numbers that carry meaning. Names (CD4), versions, links and citations are left out. */
export function findNumbers(original: string): NumberToken[] {
  const text = plain(original);
  const blocked = [POWER_OF_TEN, CITATION, IDENTIFIER].flatMap((re) =>
    [...text.matchAll(re)].map((m) => [m.index, m.index + m[0].length]),
  );
  const found: NumberToken[] = [];

  for (const m of text.matchAll(NUMBER)) {
    const start = m.index;
    let end = start + m[0].length;
    if (blocked.some(([a, b]) => start >= a && start < b)) continue;
    const before = text.slice(Math.max(0, start - 3), start);
    const after = text.slice(end, end + 12);
    const afterLongDash = /[\u2014\u2015]/.test(original[start - 1] ?? "");
    if ((!afterLongDash && /[\p{L}\d_]$|\p{L}-$|\d\.$/u.test(before)) || /^\.\d/.test(after)) continue;
    if (/^\p{L}/u.test(after) && !UNIT.test(after)) continue;

    const digits = m[0].replace(/[, ]/g, "");
    let value = Number(digits);
    let step = 10 ** -(digits.split(".")[1]?.length ?? 0);
    const percent = /^ ?(?:%|percent\b|per cent\b)/i.exec(after);
    const scale = /^ (thousand|million|billion)\b/i.exec(after);
    if (percent) end += percent[0].length;
    if (scale) {
      end += scale[0].length;
      value *= SCALE[scale[1].toLowerCase()];
      step *= SCALE[scale[1].toLowerCase()];
    }
    const opens = /^\s?(?:-|to|;|,)\s?-?\d[\d.,]*\s?(%?)/.exec(text.slice(end, end + 16));
    const isRange = opens !== null && /^\s?(?:-|to\b)/.test(opens[0]);
    // In "27-94%" the sign belongs to both numbers.
    const sharedSign = isRange && opens[1] === "%";
    // "[0.69, 0.73]" and "(95% CI: 0.69; 0.73)" are ranges too.
    const isPair = /^\s?[,;]\s?-?\d[\d.]*\s?%?\s?[\])]/.test(text.slice(end, end + 20))
      && /[[(](?:\s?9[059]%)?[^()[\]\d]{0,25}$/.test(text.slice(Math.max(0, start - 32), start));
    const last = found.at(-1);
    const closes = last?.range === true && /^\s?(?:-|to|,|;)\s?-?$/.test(text.slice(last.end, start));
    found.push({
      raw: original.slice(start, end), value, step, start, end,
      percent: percent !== null || sharedSign, range: isRange || isPair || closes,
    });
  }
  return found;
}
