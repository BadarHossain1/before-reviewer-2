import type { Paper, Place } from "@/lib/paper";

export type CheckId =
  | "abstract-numbers" | "percentages" | "figures-tables" | "broken-links"
  | "chatbot-text" | "leftover-notes" | "short-forms" | "references"
  | "statistics" | "repeated-words";

/** A piece of the paper. `start` and `end` mark the slip inside `text`. */
export interface Quote { text: string; start: number; end: number; place: Place }

export interface Finding {
  check: CheckId;
  /** `fix` only when we are sure. Everything else is `check`. */
  level: "fix" | "check";
  message: string;
  why: string;
  quotes: Quote[];
}

/**
 * `looked` says in one sentence what was compared. It is shown even when nothing was found.
 * `skipped` is a reason shown to the user. A skipped check is not a clean check.
 */
export interface CheckResult { check: CheckId; findings: Finding[]; looked?: string; skipped?: string }

export type Check = (paper: Paper) => CheckResult;
