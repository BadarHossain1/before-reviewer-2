import { counted, findAll, linesOf, quote } from "./scan";
import type { Check } from "./types";

const PHRASES = [
  /\b(?:certainly|sure|of course|absolutely)[,!.]\s*here(?:'s|’s| is| are)/gi,
  /\bas an? (?:AI|artificial intelligence)(?: language)? (?:model|assistant)\b(?=,| I\b|[”"’])/gi,
  /\bas a large language model(?=,| I\b|[”"’])/gi,
  /\bregenerate response\b/gi,
  /\bas of my (?:last|latest|most recent) (?:knowledge|training) (?:update|cut-?off)/gi,
  /\bmy knowledge cut-?off\b/gi,
  /\bhere(?:'s|’s| is) (?:a|an|the|your) (?:revised|improved|polished|rewritten|refined|updated|shortened|rephrased|paraphrased|more concise|more formal) (?:version|paragraph|abstract|text|section|introduction|draft)/gi,
  /\bhere(?:'s|’s| is) (?:a|an|the|your) (?:[\w-]+ ){0,3}(?:draft (?:of|for)|version (?:of|for) (?:your|section))\b/gi,
  /\bhow does this (?:\w+ )?(?:look|sound)(?: to you)?\?/gi, /\bif you (?:approve|agree|are happy), (?:the next step|I(?:'ll|’ll| will| can)|we (?:can|will))\b/gi,
  /(?<!here is .{0,80})\b(?:section|part|abstract|introduction|conclusion|draft) (?:of|for) your (?:paper|manuscript|thesis|article)\b/gi,
  /\bI hope this helps\b/gi,
  /\b(?:let me know|feel free to ask) if you(?:'d|’d| would)? (?:like|need|want|have)/gi,
  /\bwould you like me to\b/gi,
];
/** Codes that chatbots put in text and links. People never type these. */
const CODES = [
  /contentReference\[oaicite:\d+\]/g, /\boaicite\b/g, /\b(?:file)?cite\s?turn\d+(?:search|view|news|file|academia)\d+/g,
  /\bturn\d+(?:search|view|news|file|academia)\d+/g, /utm_source=(?:chatgpt\.com|openai|copilot\.com|perplexity(?:\.ai)?)/g,
];
/** Chatbots write bold text and headings with stars and hash signs. */
const MARKS = [/\*\*(?![^*]*\bp\s*[<=>≤])[\p{L}][^*|]{2,80}[\p{L}.:)]\*\*/gu, /^#{2,4} \p{Lu}[^|]{2,80}$/gu];

export const checkChatbotText: Check = (paper) => {
  const lines = linesOf(paper);
  return {
    check: "chatbot-text",
    looked: `We looked for leftover chatbot text in ${counted(lines.length, "paragraph and table row", "paragraphs and table rows")}.`,
    findings: lines.flatMap((line) => findAll(line, line.inTable ? [...PHRASES, ...CODES] : [...PHRASES, ...CODES, ...MARKS]).map(({ words, start }) => ({
      check: "chatbot-text", level: "check",
      message: `This looks like text left over from a chatbot: "${words}".`,
      why: "Papers have been pulled from journals because of lines like this. If you quote it on purpose, you can ignore this.",
      quotes: [quote(line, start, words.length)],
    }))),
  };
};
