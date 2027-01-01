import type { CheckId } from "@/lib/checks/types";

/** What each check is called, and an example of what it finds. The slip stands between two bars. */
export const CHECK_NAMES: Record<CheckId, { name: string; example: string; about: string }> = {
  "abstract-numbers": { name: "Numbers in the abstract", example: "kind in |84.2%| of cases", about: "The results say 82.4%." },
  percentages: { name: "Percentages", example: "45 of 120, or |35.7%|,", about: "It is 37.5%." },
  "figures-tables": { name: "Figures and tables", example: "as shown in |Table 3|", about: "There is no Table 3." },
  "broken-links": { name: "Broken links", example: "see |Error! Reference source not found|", about: "Word lost the link." },
  "chatbot-text": { name: "Chatbot leftovers", example: "|Certainly! Here is| a revised version", about: "Pasted with the rest." },
  "leftover-notes": { name: "Notes and comments", example: "|TODO|: ask the ethics board", about: "Also tracked changes and comments still in the file." },
  "short-forms": { name: "Short forms", example: "scored with the |RKS|", about: "Never explained, or explained twice." },
  references: { name: "Reference numbers", example: "it is not good |[8]|", about: "The list ends at 6." },
};
