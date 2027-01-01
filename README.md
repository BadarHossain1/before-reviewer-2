# Before Reviewer 2: Last Look

**Catch the slips before Reviewer 2 does.**

Last Look reads a research paper (Word or PDF) and shows the small mistakes that are easy to miss: a number in the abstract that does not match the results, a table that is not there, a reference that is missing from the list, a note you forgot to delete.

- **Free.** No extra cost, no account.
- **Your paper never leaves your device.** There is no server program and no tracking.
- **It points at the exact words**, says where they are and why they look wrong. It also says what it checked when nothing was found.
- **It works without internet** after the first visit, and can be added to a phone's home screen.

## What it looks for

1. Numbers in the abstract that do not appear in the rest of the paper
2. Percentages that do not add up, such as 45/120 (35.7%)
3. Test results that do not fit, such as t(28) = 2.20, p = 0.006, and ranges that do not hold their own value
4. Figures and tables that are mentioned but missing, or never mentioned
5. References that do not match the list, by number or by name and year, and papers listed twice
6. Broken links, such as "Error! Reference source not found", and garbled letters
7. Text left over from a chatbot
8. Notes, comments and tracked changes still in the file
9. Doubled words, such as "the the"
10. Short forms that are never explained, or explained twice

"Fix" is for things it is sure about. "Check" is for things worth a look. It can miss slips, and it does not judge the science.

## Run it

```
npm install
npm run dev            # http://localhost:3000
npm test               # unit tests
npm run build          # plain files in out/
npm run test:browser   # needs the build, and Chrome
```

`scripts/real-papers/` downloads open-access papers and measures the checks on them. The papers are not part of this project.

## Built with

Next.js (exported as plain files), [mammoth](https://github.com/mwilliamson/mammoth.js) for Word and [PDF.js](https://mozilla.github.io/pdf.js/) for PDF.

Built by [Badar Hossain](https://badar-hossain.me/), [Ravenence](https://ravenence.com).
