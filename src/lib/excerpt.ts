import type { Quote } from "@/lib/checks/types";

const AROUND = 100;
const LONGEST = 240;

/** The slip with a few words on both sides. Cut at a space, so no word is broken. */
export function excerpt({ text, start, end }: Quote): { before: string; slip: string; after: string } {
  let before = text.slice(0, start);
  let after = text.slice(end);
  let slip = text.slice(start, end);
  if (before.length > AROUND) before = `… ${before.slice(before.indexOf(" ", before.length - AROUND) + 1)}`;
  if (after.length > AROUND) after = `${after.slice(0, after.lastIndexOf(" ", AROUND) + 1)}…`;
  if (slip.length > LONGEST) slip = `${slip.slice(0, LONGEST)}…`;
  return { before, slip, after };
}
