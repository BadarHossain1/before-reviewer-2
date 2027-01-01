# AGENTS.md — Before Reviewer 2

Every AI coding agent (Claude Code, Codex, Cursor, etc.) reads this file first, at the start of every session.
Keep it short. Facts and rules go here. Longer details go in `_docs/` (public) and `_private/` (only on our computer, never pushed), and are read only when needed.

## Project in one line
A free website with three small tools for research authors. The first, **Last Look**, finds small slips in a Word or PDF paper, fully inside the browser. Built by Badar Hossain, Ravenence.

## Commands
| Job | Command |
|---|---|
| Install dependencies | `npm install` |
| Run locally | `npm run dev` |
| Run tests | `npm test` |
| Lint / type check | `npm run lint` and `npm run typecheck` |
| Build | `npm run build` (writes `out/`, then locks the pages and makes `sw.js`) |
| Browser tests | `npm run test:browser` after a build. `SITE=https://... npm run test:browser` tests the live site |
| Try the checks on real papers | `npm run prove` |

## Hard rules
- **Paper text never leaves the device.** No server code, no AI calls, no tracking scripts.
- Show paper text as plain text only. Never use `dangerouslySetInnerHTML`.
- A result is `fix` only when we are sure. Everything else is `check`. Never call a guess "wrong".
- Never write "AI reviewer", "guarantee" or "error-free" on the site. Use plain, simple English.
- Say how ChatGPT or Gemini perform only from our own test, with its date and model. Never mock people for using them.
- The repo is public. Plans and accuracy notes stay in `_private/`. Push only `main`.
- Never commit real papers (`tests/papers/real/`), secrets or `.env` files.
- Work on **one task at a time**, in the order of `_private/tasks.md`.
- **Ask before adding a dependency.** Ask before starting a subagent.
- **Commit often**, with small, clear messages.
- Don't call work done until the tests pass and the change has been seen working.
- This Next.js version is newer than most training data. Check `node_modules/next/dist/docs/` before using a Next.js feature.

## Which doc to read, and when
| Read this | When |
|---|---|
| `_private/plan.md` | You need to know what the product is, who uses it, or what is out of scope |
| `_private/tasks.md` | Finding the next build step, its files and its tests |
| `_private/process.md` | Before starting any issue, or when working as the orchestrator |
| `_private/task-template.md` | Writing or grooming an issue |
| `_private/team/pm.md` | You are asked to groom / refine an issue |
| `_private/team/software-engineer.md` | You are asked to implement an issue |
| `_private/team/qa-engineer.md` | You are asked to verify an issue |
| `_private/testing-guidelines.md` | Writing or changing tests *(if the file exists)* |
| `_docs/design-system.md` | Touching UI: colours, spacing, components *(if the file exists)* |

## Lessons learned
- Made-up Word files hide real problems. Run `npm run prove` on the real ones after changing a reader (`python scripts/real-papers/fetch-word.py` downloads them).
- In tests, copy file data with `new Uint8Array(readFileSync(path)).buffer`, or the pretend browser refuses it.
- With the `i` flag, `\p{Lu}` matches small letters too. Write `[Ff]ig` instead.
- The offline script must give a worker a new answer, not the saved one, or the worker loses its settings.
<!-- Add one line each time an agent repeats a mistake, so it stops happening. -->
