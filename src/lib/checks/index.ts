import type { Paper } from "@/lib/paper";
import { checkAbstractNumbers } from "./abstract-numbers";
import { checkBrokenLinks } from "./broken-links";
import { checkChatbotText } from "./chatbot-text";
import { checkFiguresTables } from "./figures-tables";
import { checkLeftoverNotes } from "./leftover-notes";
import { checkPercentages } from "./percentages";
import { checkReferences } from "./references";
import { checkRepeatedWords } from "./repeated-words";
import { checkShortForms } from "./short-forms";
import { checkStatistics } from "./statistics";
import type { Check, CheckId, CheckResult } from "./types";

/** Every check, in the order the user sees them. */
export const CHECKS: Record<CheckId, Check> = {
  "abstract-numbers": checkAbstractNumbers,
  percentages: checkPercentages,
  statistics: checkStatistics,
  "figures-tables": checkFiguresTables,
  references: checkReferences,
  "broken-links": checkBrokenLinks,
  "chatbot-text": checkChatbotText,
  "leftover-notes": checkLeftoverNotes,
  "repeated-words": checkRepeatedWords,
  "short-forms": checkShortForms,
};

/** `clean` counts the checks that ran and found nothing. Skipped checks are not clean. */
export interface Report { results: CheckResult[]; fix: number; check: number; clean: number; notices: string[] }

export function runChecks(
  paper: Paper, checks: Record<CheckId, Check> = CHECKS, onResult: (result: CheckResult) => void = () => {},
): Report {
  const run = (id: CheckId): CheckResult => {
    try {
      return checks[id](paper);
    } catch {
      return { check: id, findings: [], skipped: "This check could not run on this paper." };
    }
  };
  const results = (Object.keys(checks) as CheckId[]).map((id) => {
    const result = run(id);
    onResult(result);
    return result;
  });
  const count = (level: "fix" | "check") => results.flatMap((r) => r.findings).filter((f) => f.level === level).length;
  return {
    results, fix: count("fix"), check: count("check"),
    clean: results.filter((r) => r.findings.length === 0 && !r.skipped).length,
    notices: [...paper.notices, ...(isEnglish(paper) ? [] : ["This tool is made for papers in English."])],
  };
}

/** In English text, about one word in three is one of these. */
const SMALL_WORDS = /\b(?:the|of|and|in|to|for|with|that|was|were|by|is|are|this|from|be|it|at)\b/gi;

function isEnglish(paper: Paper): boolean {
  const text = paper.blocks.filter((b) => b.part !== "references").map((b) => b.text).join(" ");
  const words = text.match(/\p{L}+/gu)?.length ?? 0;
  return words < 100 || (text.match(SMALL_WORDS)?.length ?? 0) / words > 0.12;
}
