# Phase 7: AI contribution mentor

**Result: PARTIAL.** Everything is built and tested. No answer from a real model has been judged, because no provider account was authorized. The page is useful without AI, and that part is verified live.

## Delivered

- A Plan page for one issue, linked from the issue page, the popup and the side panel: the project's setup and check commands, the files the issue names, what the guide asks for, and a plan to edit and copy.
- A source viewer with the original line numbers, and a list of what was left out.
- An optional AI explanation. The page first names the provider, the model, the sources and what is not sent. Each statement links to its lines, and statements without a source are labeled.
- Cancel, ask again, and "Keep for 30 days" with a delete button. Nothing is kept unless asked.
- A provider interface in the service with an Anthropic adapter, limits per account and in total, and a hand-run evaluation of five issues.
- The project's own rules about AI tools are shown above the AI section when its guide has them.

## Decisions

- Off by default. The service needs a provider and a key in its environment, and only connected accounts can ask.
- The service checks every answer: citations must exist, commands and files must stand in the lines they cite, and unknown links are removed. The page says how many parts were removed.
- A request is counted before the provider is called, so failures cannot lead to unlimited cost.
- Anthropic may answer with a fallback model when the first one declines. The page shows which model answered. (Removed in 0.7.1 at the owner's request.)

## Evidence

Live GitHub data, as a guest, without AI, on 2026-12-28:

| Issue                                 | Result                                                                                                   | Time  |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------- | ----- |
| astral-sh/ruff 32327                  | 12 commands, including the three that the guide asks for before a pull request; 7 sources; AI rule shown | 2.8 s |
| vitejs/vite 17700                     | 12 commands from inline code; 6 sources                                                                  | 2.8 s |
| pallets/flask 5815, at GitHub's limit | The issue, with comments, guide and README marked "not available"                                        | 1.8 s |
| excalidraw/excalidraw 1, not an issue | "No public data for this page"                                                                           | 0.9 s |

Reading real guides found and fixed five defects: commands in inline code and with variables in front were missed, a clone was listed as a check, remarks were part of commands, the guide could appear twice, and "Ruff" as a project name counted as a style rule.

With a **stand-in for the provider**, through the real Anthropic SDK and the real service:

- The browser test sends, reads, follows a citation to its line, uses the draft, keeps and deletes an answer, cancels a request and sees a refusal. The stand-in invents a file, a command, a link and markup: the first three are removed and the last is shown as text.
- Service tests cover invalid citations, injected source endings, refusals, cut-off and malformed answers, timeouts, a busy provider, one request at a time, limits per account and in total, and no session.
- The accessibility scan found nothing. Light and dark were inspected at 1280 and 380 pixels. Screenshots, with stand-in answers: [answer](images/phase-7-answer-stand-in.png), [consent, dark](images/phase-7-consent-dark-stand-in.png).

| Check              | Result                                                                             |
| ------------------ | ---------------------------------------------------------------------------------- |
| Local checks       | 163 unit, 55 browser and 106 service tests, format, lint, types, dependency audits |
| Package            | 584,980 bytes (558,194 before); no new permission                                  |
| Requests to GitHub | 7 observed per new issue, and one more for each file it names, up to three         |

## Not verified

- Quality, latency and cost of real answers. Owner: add a key as in [local setup](../LOCAL_SETUP.md#optional-ai-explanations), then run `uv run python -m evals.mentor` in `backend/`.
- The page with a real connected account.

## Known limits

- The checks prove that a cited line exists, not that it supports the statement.
- Long documents are cut to the sections whose titles suggest setup, tests or contributing.
- The limits on simultaneous requests are counted in the memory of the one service process.

## Commit and hosted CI

`19ff956f2bb4da6ae43a729a62188979787e71d8`: [all three jobs passed](https://github.com/YushBytes/OpenSource-Lens/actions/runs/52258815932).
