import { counted, findAll, linesOf, quote, type Line } from "./scan";
import type { Check, Finding } from "./types";

const NOTES = [
  /\bTO-?DO\b(?!\p{L})/gu, /\blorem ipsum\b/gi, /\bX{2,}(?:\.X+)?\s?%/g,
  // Journals ask for "[Insert Table 3 about here]", so that one is fine.
  /\[(?:insert|add|todo|your|placeholder)\b(?![^\]]*\b(?:table|fig(?:ure)?)\b)[^\]]{0,80}\]/gi,
  /[[(](?:cite|citations?|refs?|references?)(?: needed| here| missing)?\??[\])]/gi,
];
const TBD = /\bTBD\b/g;

export const checkLeftoverNotes: Check = (paper) => {
  const lines = linesOf(paper);
  // In some papers TBD is a real short form, explained as "(TBD)".
  const patterns = lines.some((l) => l.text.includes("(TBD)")) ? NOTES : [...NOTES, TBD];
  // In a table, "1.00 (ref)" is the group that the others are compared with.
  const isGroup = (line: Line, words: string) => line.inTable && /^\((?:ref|reference)\)$/i.test(words);
  const findings = lines.flatMap((line) => findAll(line, patterns).filter(({ words }) => !isGroup(line, words)).map(({ words, start }): Finding => ({
    check: "leftover-notes", level: "fix",
    message: `A note was left in the text: "${words}".`,
    why: "This looks like a note to yourself or a placeholder that was never filled in.",
    quotes: [quote(line, start, words.length)],
  })));

  const { comments, trackedChanges } = paper.leftovers;
  const still = (n: number, what: string, why: string): Finding[] => (n === 0 ? [] : [{
    check: "leftover-notes", level: "check", message: `There ${n === 1 ? "is" : "are"} ${counted(n, what)} still in the file.`, why, quotes: [],
  }]);
  findings.push(
    ...still(comments, "comment", "Editors and reviewers can read comments that are left in the file."),
    ...still(trackedChanges, "tracked change", "Editors and reviewers can see what you changed. In Word, choose Review, then Accept All Changes."),
  );
  return {
    check: "leftover-notes", findings,
    looked: `We looked for notes, comments and tracked changes in ${counted(lines.length, "paragraph and table row", "paragraphs and table rows")}.`,
  };
};
