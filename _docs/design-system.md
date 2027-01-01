# Design system

Read when touching the screens. The idea: a manuscript on an editor's desk, marked with pencils. All values are in `src/app/globals.css`.

- **Colours:** `desk` (page), `sheet` (paper), `ink` and `quiet` (text), `red` only for "Fix", `blue` only for "Check" and focus. No other colours, except the Ravenence logo in the last line, which keeps its own.
- **Type:** STIX Two Text for titles and for words that come from the paper. Schibsted Grotesk for everything we say.
- **Pencil marks:** a circle for short slips, a line under long ones (`Marked`). The mark in the headline is the editor's sign for two swapped letters, and the slip there is on purpose.
- **The sheet** has line numbers on the left, as on a paper sent to reviewers. The same sheet holds the start, the progress and the results.
- **The home page** has three parts: the start, the slips it looks for (marked on a sheet, in three groups), and one box on why not a chatbot. Say that it is free. Do not explain how it is made.
- **Screens must have:** start, working, results, nothing found, and an error that says what to do next. Nothing wider than 320 px.
- **Words:** short and plain. Dry humour about Reviewer 2 is fine, never about the author.
- Do not use class names that Tailwind also uses (`ring`, `line-*`): they bring their own styles.
