import { counted, findAll, linesOf, quote } from "./scan";
import type { Check } from "./types";

const PATTERNS = [
  /\bError!\s*(?:Reference source not found|Bookmark not defined|No text of specified style in document|No bookmark name given|Not a valid link)/gi,
  /\b(?:Fig(?:ure)?s?\.?|Tables?|Sections?|Eq(?:uation)?s?\.?|Appendix|Chapter)\s*\(?\?{2,}\)?/gi,
  /\[(?:[\d\s,;-]*[,;]\s*)?\?+(?:\s*[,;][\d\s,;?-]*)?\]/g,
];

/** Word and LaTeX leave these behind when a link inside the paper stops working. */
export const checkBrokenLinks: Check = (paper) => {
  const lines = linesOf(paper);
  return {
    check: "broken-links",
    looked: `We looked for broken links in ${counted(lines.length, "paragraph and table row", "paragraphs and table rows")}.`,
    findings: lines.flatMap((line) => findAll(line, PATTERNS).map(({ words, start }) => ({
      check: "broken-links", level: "fix",
      message: `A link in the text is broken: "${words}".`,
      why: "Word shows this when the table, figure or reference it pointed to was moved or deleted.",
      quotes: [quote(line, start, words.length)],
    }))),
  };
};
