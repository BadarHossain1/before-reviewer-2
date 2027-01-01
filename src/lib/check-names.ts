import type { CheckId } from "@/lib/checks/types";

/** What each check is called, and an example of what it finds. The slip stands between two bars. */
export const CHECK_NAMES: Record<CheckId, { name: string; example: string; about: string }> = {
  "abstract-numbers": { name: "Numbers in the abstract", example: "kind in |84.2%| of cases", about: "The results say 82.4%." },
  percentages: { name: "Percentages", example: "45/120 (|35.7%|) reviewers", about: "It is 37.5%." },
  statistics: { name: "Test results", example: "t(28) = 2.20, |p = 0.006|", about: "These numbers give p = 0.036. Ranges are checked too." },
  "figures-tables": { name: "Figures and tables", example: "as shown in |Table 3|", about: "There is no Table 3. Also ones you never mention." },
  references: { name: "References", example: "it is not good |[8]|", about: "The list ends at 6. Also papers listed twice, or never cited." },
  "broken-links": { name: "Broken links and letters", example: "see |Error! Reference source not found|", about: "Word lost the link. Also letters that came out garbled." },
  "chatbot-text": { name: "Chatbot leftovers", example: "|Certainly! Here is| a revised version", about: "Pasted with the rest." },
  "leftover-notes": { name: "Notes and comments", example: "|TODO|: ask the ethics board", about: "Also comments and tracked changes still in the file." },
  "repeated-words": { name: "Doubled words", example: "the mean of |the the| farms", about: "The eye jumps over it." },
  "short-forms": { name: "Short forms", example: "scored with the |RKS|", about: "Never explained, or explained twice." },
};

/** The same checks, in the order and groups of the home page. */
export const GROUPS: { title: string; checks: CheckId[] }[] = [
  { title: "Numbers that disagree", checks: ["abstract-numbers", "percentages", "statistics"] },
  { title: "Links that lead nowhere", checks: ["figures-tables", "references", "broken-links"] },
  { title: "Words that need another look", checks: ["chatbot-text", "leftover-notes", "repeated-words", "short-forms"] },
];
