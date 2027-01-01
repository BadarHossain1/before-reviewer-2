import { counted, linesOf, quote } from "./scan";
import type { Check, Finding } from "./types";

/** Small words that are never right twice. "That that", "had had" and "in in" can be. */
const SMALL = "the|an?|of|to|and|or|for|with|as|is|are|was|were|be|by|from|at|this|these|its|their|we|it|which|has|have|not|can|may|between|than";
/** Longer words, in small letters. */
const PATTERN = new RegExp(String.raw`(?<![\p{L}\d'’.-])(?:(${SMALL})\s+\1|(\p{Ll}{5,})\s+\2)(?![\p{L}\d'’-])`, "gu");
/** "Delta delta Ct", "many many" and names in Latin are written like this on purpose. */
const ON_PURPOSE = /^(?:delta|alpha|gamma|sigma|never|really|pairs?|bilin|there|blah|gorilla|bison|vulpes|meles|rattus|lutra|regia|margaritifera)$/;

/** "the the" */
export const checkRepeatedWords: Check = (paper) => {
  const isWord = paper.source === "docx";
  const headings = new Set(paper.blocks.filter((b) => b.kind === "heading").map((b) => b.text));
  const texts = linesOf(paper).filter((b) => (isWord || !b.inTable) && b.part !== "references" && b.part !== "front" && !headings.has(b.text));
  const found = texts.flatMap((block) => [...block.text.matchAll(PATTERN)]
    // The cells of a table are short, and "Group group" can be right there.
    .filter((m) => (m[1] !== undefined || !block.inTable) && !ON_PURPOSE.test(m[1] ?? m[2]) && !inMaths(block.text, m.index) && (isWord || isInSentence(block.text, m.index, m[0].length)))
    .map((m) => ({ word: m[1] ?? m[2], quote: quote(block, m.index, m[0].length) })));
  const level: Finding["level"] = isWord ? "fix" : "check";
  return {
    check: "repeated-words",
    looked: `We read ${counted(texts.reduce((n, b) => n + b.text.split(/\s+/).length, 0), "word")}.`,
    findings: found.map(({ word, quote: q }) => ({
      check: "repeated-words", level, message: `A word is there twice: "${word} ${word}".`,
      why: "This is easy to miss, because the eye jumps over it. It often happens when a sentence is changed.", quotes: [q],
    })),
  };
};

/** In a PDF, the words of a picture can stand in a row: "Stack Stack forecast forecast forecast". */
const isInSentence = (text: string, at: number, length: number) =>
  /\b(?:the|of|and|in|to|is|are|was|were|for|with)\b/.test(text.slice(Math.max(0, at - 60), at) + text.slice(at + length, at + length + 60)) && /(?:^|[\p{Ll}\d,;)%][.,;)]?\s)$/u.test(text.slice(0, at)) && /^(?:[.,;)]|\s[\p{Ll}\d(])/u.test(text.slice(at + length)) && !new RegExp(`^\\s${text.slice(at, at + length).split(/\s/)[0]}\\b`).test(text.slice(at + length));

/** "a a" and "is is" turn up between symbols. */
const inMaths = (text: string, at: number) => /[=+∑∈<>{}^]/.test(text.slice(Math.max(0, at - 12), at + 20));
