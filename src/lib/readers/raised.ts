const DIGITS = /^[\d\s,;\u2010-\u2015-]*\d[\d\s,;\u2010-\u2015-]*$/;
/** After these, one raised digit is a power: "5 m^2", "(x)^2". */
const UNIT = /(?:\d|(?<!\p{L})(?:k?m|cm|mm|R|r|I|χ|η|s|h)|\))$/u;
/** After these, any raised number is a power: "10^12", "10−^22", "x ∈ R^802", "{x}^802", "R^802×^8". */
const MATHS = /(?:(?<![\d.,])10\s?[\u2010-\u2015\u2212-]?|[}×·]|[∈=+*/<>≤≥(]\s?\p{L}|\^\d+)\s*$/u;

/** Raised digits are a power after a digit, a unit or a symbol. Anywhere else they are a reference ("known [12]"). */
export function asRaised(before: string, raised: string): string {
  const text = raised.trim();
  if (!DIGITS.test(text) && !/^\u2212\d{1,3}$/.test(text)) return raised;
  const isPower = (MATHS.test(before) && /^[\u2010-\u2015\u2212-]?\d+$/.test(text))
    || (UNIT.test(before) && /^[\u2010-\u2015\u2212-]?\d$/.test(text));
  return isPower ? `^${text}` : ` [${text}]`;
}
