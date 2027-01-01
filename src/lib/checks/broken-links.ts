import { counted, findAll, linesOf, quote } from "./scan";
import type { Check, Finding } from "./types";

const PATTERNS = [
  /\bError!\s*(?:Reference source not found|Bookmark not defined|No text of specified style in document|No bookmark name given|Not a valid link)/gi,
  /\b(?:Fig(?:ure)?s?\.?|Tables?|Sections?|Eq(?:uation)?s?\.?|Appendix|Chapter)\s*\(?\?{2,}\)?/gi,
  /\[\d[\d\s,;-]*\?\s*\]/g,
  /\[(?:[\d\s,;-]*[,;]\s*)?\?+(?:\s*[,;][\d\s,;?-]*)?\]/g,
];

/** "â€œ" stands where a quotation mark was, and "Ã©" where an é was. */
const GARBLED = /\u00E2\u20AC[\u0080-\u00BF\u2018-\u203A\u0152\u0153\u02DC\u2122?]?|\u00C3[\u0080-\u00BF]|\u00C2(?=[\u00A0\u00B0\u00B1\u00B5\u00B7])|\u00EF\u00BF\u00BD|\uFFFD/g;

/** Word and LaTeX leave these behind when a link inside the paper stops working. */
export const checkBrokenLinks: Check = (paper) => {
  const lines = linesOf(paper);
  const garbled = lines.flatMap((line) => findAll(line, [GARBLED]).map((g) => ({ ...g, line })));
  const isSure = paper.source === "docx" && garbled.some((g) => g.words.length > 1);
  return {
    check: "broken-links",
    looked: `We looked for broken links and broken letters in ${counted(lines.length, "paragraph and table row", "paragraphs and table rows")}.`,
    findings: [...lines.flatMap((line) => findAll(line, PATTERNS).map(({ words, start }): Finding => ({
      check: "broken-links", level: "fix",
      message: `A link in the text is broken: "${words}".`,
      why: "Word shows this when the table, figure or reference it pointed to was moved or deleted.",
      quotes: [quote(line, start, words.length)],
    }))), ...(garbled.length === 0 ? [] : [{
      check: "broken-links", level: isSure ? "fix" : "check",
      message: `Some letters or marks are broken in ${counted(new Set(garbled.map((g) => g.line)).size, "place")}, such as "${garbled[0].words}".`,
      why: "This happens when text is copied or converted with the wrong settings. Quotation marks, dashes and accents are lost.",
      quotes: [...new Map(garbled.map((g) => [g.line, quote(g.line, g.start, g.words.length)])).values()],
    } satisfies Finding])],
  };
};
