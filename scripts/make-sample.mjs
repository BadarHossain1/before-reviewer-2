// Makes public/sample-paper.docx: a made-up paper with one or more slips for each of the checks.
// Run it again after a change: node scripts/make-sample.mjs
import { writeFileSync } from "node:fs";
import { AlignmentType, Document, HeadingLevel, Packer, Paragraph, Table, TableCell, TableRow, TextRun, WidthType } from "docx";

const h = (text) => new Paragraph({ text, heading: HeadingLevel.HEADING_1, spacing: { before: 280, after: 120 } });
const p = (text, options = {}) => new Paragraph({ children: [new TextRun(text)], spacing: { after: 160, line: 320 }, ...options });
const table = (rows) => new Table({
  width: { size: 100, type: WidthType.PERCENTAGE },
  rows: rows.map((r) => new TableRow({ children: r.map((c) => new TableCell({ children: [new Paragraph(c)] })) })),
});

const children = [
  new Paragraph({ text: "Does Coffee Make Reviewer 2 Kinder? A Randomised Trial", heading: HeadingLevel.TITLE, alignment: AlignmentType.CENTER }),
  p("A. Nonymous, B. Etal and C. Orresponding", { alignment: AlignmentType.CENTER }),
  p("Department of Mild Regret, University of Somewhere", { alignment: AlignmentType.CENTER }),

  h("Abstract"),
  p("Reviewer 2 is feared in every field, but the causes are not well understood. We gave free coffee to 120 reviewers and compared them with 118 reviewers who got only hot water. Reviews written after coffee were rated as kind in 84.2% of cases, against 31.5% after hot water. The mean length of an angry paragraph fell from 412 to 167 words. Coffee is a cheap way to improve peer review."),
  p("Keywords: coffee, peer review, kindness, despair"),

  h("1. Introduction"),
  p("Peer review is the best system we have, and most authors cry only a little [1]. Earlier work has looked at the mood of editors [2] and at the long silence after submission [3]. Reviewer 2 has been described in many fields [1, 4], but no one has tried to help."),
  p("Certainly! Here is a revised version of your paragraph: We asked a simple question. Is Reviewer 2 a bad person, or just tired?"),

  h("2. Methods"),
  p("We invited reviewers from 14 journals. Each one was given either coffee or hot water by chance. The mood of each review was scored with the RKS, where a high RKS means a kind review. Two authors gave each review an RKS without knowing the group. The steps of the study are shown in Figure 1."),
  p("Figure 1. The steps of the study, from invitation to apology."),
  p("TODO: ask the ethics board if hot water counts as harm."),

  h("3. Results"),
  p("In the coffee group, 82.4% of the reviews were rated as kind, against 31.5% in the hot water group (Table 1). The words \"with great interest\" were used by 45/120 (35.7%) reviewers after coffee. The mean length of an angry paragraph fell from 412 to 167 words, as shown in Error! Reference source not found."),
  p("Table 1. Kind reviews in both groups."),
  table([["Group", "Reviewers", "Kind reviews", "Angry words (mean)"], ["Coffee", "120", "82.4%", "167"], ["Hot water", "118", "31.5%", "412"]]),
  p(""),
  p("Kind reviews also had more exclamation marks, t(236) = 2.20, p = 0.006, and we counted all of the the smiling faces. The effect was the same for morning and evening reviews (Table 3). Three reviewers asked for a second cup and accepted the paper with no changes."),
  p("Figure 2. A happy reviewer (artist's impression)."),

  h("4. Discussion"),
  p("Coffee made reviews kinder and shorter. This fits with a large study of editors, who also like coffee [5]. Our trial was short, and we do not know what happens when the coffee runs out. One earlier study suggests that it is not good [8]."),

  h("5. Conclusion"),
  p("Before you submit, send coffee."),

  h("References"),
  ...[
    "Sigh A, Groan B. Crying after peer review: a survey. J Mild Regret. 2019;4:12-19.",
    "Desk R. What editors feel on a Monday. Ann Editor Stud. 2020;7:101-108.",
    "Wait L, Longer M. Under review since March. J Slow Sci. 2018;2:1-340.",
    "Tu R. In defence of Reviewer 2. Rev Rev. 2021;2:2-22.",
    "Bean C, Mugg D. Coffee and the editor. Hot Drinks Res. 2022;9:45-51.",
    "Late N. A paper that nobody cited. J Lonely Results. 2017;1:1-2.",
  ].map((text, i) => p(`[${i + 1}] ${text}`)),
];

const doc = new Document({ creator: "Before Reviewer 2", title: "Sample paper with slips", styles: { default: { document: { run: { font: "Times New Roman", size: 24 } } } }, sections: [{ children }] });
writeFileSync(new URL("../public/sample-paper.docx", import.meta.url), await Packer.toBuffer(doc));
