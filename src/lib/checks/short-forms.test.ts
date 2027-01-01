import { expect, test } from "vitest";
import { checkShortForms } from "./short-forms";
import { paperOf, results } from "./testing";

const run = (...lines: string[]) => results(checkShortForms, paperOf(...lines));

test("used but never explained", () => {
  expect(run("We used LSTM here.", "The LSTM did well. LSTM won.")).toEqual(['check: "LSTM" is used 3 times but never explained.']);
});

test("many at once become one result, the most used first", () => {
  const text = ["AQQ", "BQQ", "CQQ", "DQQ", "EQQ", "FQQ"].map((w, i) => `${w} `.repeat(3 + i)).join("and ");
  const { findings } = checkShortForms(paperOf(text));
  expect(findings.map((f) => f.message)).toEqual(["6 short forms are used but never explained: FQQ, EQQ, DQQ, CQQ, BQQ and AQQ."]);
  expect(findings[0].quotes).toHaveLength(6);
});

test.each([
  ["explained", "We used long short-term memory (LSTM).", "The LSTM did well. LSTM is good."],
  ["explained the other way round", "We used LSTM (long short-term memory).", "The LSTM did well."],
  ["explained as a plural", "We used convolutional neural networks (CNNs).", "A CNN did well. One CNN won."],
  ["explained with more in the brackets", "The body mass index (BMI, kg/m2) rose.", "BMI fell. BMI rose."],
  ["in a list of short forms", "Abbreviations: LSTM, long short-term memory; BERT, bidirectional encoder.", "LSTM and BERT. LSTM and BERT."],
  ["used only twice", "We used LSTM here.", "The LSTM did well."],
  ["names in a lab", "DAPI, GAPDH and ImageJ.", "DAPI, GAPDH and ImageJ.", "DAPI, GAPDH, ImageJ, MLO-Y4, MLO-Y4, MLO‐Y4."],
  ["known by everyone", "DNA from the USA.", "The DNA was from the USA. DNA, USA."],
  ["roman numbers", "In phase III and group IV.", "Phase III and group IV. III, IV."],
  ["genes and codes with digits", "We saw TP53 and CD8.", "TP53 and CD8 rose. TP53, CD8."],
  ["a normal word in capitals", "It was ONLY seen.", "It was only clear. It was ONLY found. ONLY then."],
])("clean: %s", (_, ...lines) => expect(run(...lines)).toEqual([]));

test("explained twice", () => {
  expect(run("We used long short-term memory (LSTM).", "A long short-term memory (LSTM) is a network.")).toEqual(['check: "LSTM" is explained 2 times.']);
});

test("several explained twice become one result", () => {
  const line = "We used long short-term memory (LSTM) and a gated recurrent unit (GRU).";
  expect(run(line, line)).toEqual(["check: 2 short forms are explained more than once: LSTM and GRU."]);
});

test("once in the abstract and once in the body is normal", () => {
  expect(run("# Abstract", "We used long short-term memory (LSTM).", "# Introduction", "A long short-term memory (LSTM) is a network. LSTM won.")).toEqual([]);
});

test("it says what it looked at", () => {
  expect(checkShortForms(paperOf("We used long short-term memory (LSTM).", "LSTM and GRU.")).looked).toBe("We looked at 2 short forms.");
});
