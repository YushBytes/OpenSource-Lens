# Phase 9: Open-source career intelligence

**Result: PARTIAL.** Everything is built and tested, and the page is verified with live public histories. No draft from a real model has been judged.

## Delivered

- A Portfolio page, opened from Activity, for the past 30 or 90 days, 12 months or any year.
- Evidence: main languages, topics and kinds of the projects, work merged in other owners' projects, dates, and a list of what is missing.
- Up to five next steps by fixed rules, each with its reason and a link into issue search, repository search or GitHub. Two can become a goal with one click.
- A Markdown text with selectable sections. It can be edited, copied and saved. Its sources and limits cannot be left out.
- Optional AI drafts of a summary, résumé lines and interview questions, only for the connected account about itself.

## Decisions

- No score, ranking or comparison. The page says that the share of languages is not a measure of skill.
- The page belongs to Activity and uses its loaded data, so it adds no request and no navigation item.
- "Other owners" instead of "other people", because someone can maintain a project that an organization owns, and GitHub's search does not tell.
- Nothing is claimed to be absent when a kind of work is only partly loaded.
- The service removes any drafted line with a number or a role, such as "led", that its source does not contain.

## Evidence

Live, as a guest, on 2026-12-28:

| History                      | Result                                                                                                                        | Time  |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------- | ----- |
| davidism, 90 days            | 34 pull requests, 10 issues, 5 reviews, 7 projects, all loaded                                                                | 2.7 s |
| sapphi-red, 12 months, dense | 200 of 1,286 pull requests, 200 of 232 issues, 200 of 1,305 reviews, and 10 projects without details. The page says all of it | 6.2 s |
| octocat, 12 months, no work  | Nothing to describe, and one next step                                                                                        | 1.8 s |

With stand-ins: a connected account's draft loses an invented number and a role, the export contains exactly the edited text, hostile titles are escaped, and a phone width fits. The accessibility scan passed in light and dark. Screenshots: [live](images/phase-9-portfolio-live.png), taken before "other people" became "other owners", and [with a stand-in answer, dark](images/phase-9-portfolio-dark-stand-in.png).

| Check              | Result                                                                             |
| ------------------ | ---------------------------------------------------------------------------------- |
| Local checks       | 188 unit, 62 browser and 113 service tests, format, lint, types, dependency audits |
| Package            | 628,161 bytes (608,508 before); no new permission                                  |
| Requests to GitHub | None beyond those of Activity                                                      |

## Not verified

- Real AI drafts, and the page with a real connected account.
- Offline, the page uses the same saved copy as Activity, which has its own test. The portfolio was not tried offline separately.

## Known limits

- An invented number written as a word is not caught, so the page asks people to read the text before they share it.
- A project's main language says nothing about which language a change was written in.

## Commit and hosted CI

`7561fe25bdd7b32d4f4fc60e7bb621b077294c45`: all three jobs passed in [run 52262437441](https://github.com/YushBytes/OpenSource-Lens/actions/runs/52262437441).
