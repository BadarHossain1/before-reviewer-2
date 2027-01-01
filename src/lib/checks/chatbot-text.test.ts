import { expect, test } from "vitest";
import { checkChatbotText } from "./chatbot-text";
import { marked, paperOf, results } from "./testing";

test.each([
  ["Certainly, here is a possible introduction for your topic:", "Certainly, here is"], ["Certainly! Here are the results.", "Certainly! Here are"],
  ["As an AI language model, I cannot say.", "As an AI language model"], ["Regenerate response", "Regenerate response"],
  ["This holds as of my last knowledge update.", "as of my last knowledge update"], ["Some said “As an AI language model” often.", "As an AI language model"],
  ["Here is a revised version of your abstract:", "Here is a revised version"], ["I hope this helps!", "I hope this helps"],
  ["This is known :contentReference[oaicite:3]{index=3}.", "contentReference[oaicite:3]"], ["It is known citeturn0search4.", "citeturn0search4"],
  ["See https://example.org/a?utm_source=chatgpt.com for more.", "utm_source=chatgpt.com"], ["We used **three main groups** here.", "**three main groups**"],
  ["## Key Findings of the Study", "## Key Findings of the Study"],
])("shown as a check, never a fix: %s", (text, words) => {
  expect(results(checkChatbotText, paperOf(text))).toEqual([`check: This looks like text left over from a chatbot: "${words}".`]);
  expect(marked(checkChatbotText, paperOf(text))).toEqual([words]);
});

test.each([
  "Here is the evidence.", "This certainly helps.", "We studied a large language model.", "The response was regenerated.",
  "*p < 0.05, **p < 0.01, ***p < 0.001.", "The AI model was trained.", "# Mean access per unit", "We hope this helps future work.",
])("clean: %s", (text) => expect(results(checkChatbotText, paperOf(text))).toEqual([]));

test("links in the reference list are looked at too", () => {
  expect(results(checkChatbotText, paperOf("# References", "1. Smith. https://a.org/?utm_source=chatgpt.com"))).toHaveLength(1);
});

test.each([
  "Here is the IEEE-formatted draft for Section IV: Results.", "How does this section look to you?", "If you approve, the next step is to write Section IV.",
  "We end with the final section of your paper.",
])("talk between an author and a chatbot: %s", (text) => expect(results(checkChatbotText, paperOf(text))).toHaveLength(1));

test.each(["Here is the final version of the model.", "How does this change affect farms?", "If you approve, sign the form."])("but not: %s", (text) =>
  expect(results(checkChatbotText, paperOf(text))).toEqual([]));
