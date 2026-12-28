# Phase 8: Pull request intelligence

**Result: PARTIAL.** Everything is built and tested, and the page is verified with live pull requests. As in Phase 7, no answer from a real model has been judged.

## Delivered

- A Review page, opened from the navigation, from the popup and side panel on a pull request, or by pasting an address.
- What the change touches, by kind of file; the issues it closes; checks on the newest commit; the standing review of each person, and whether it was for an earlier commit; conflicts.
- Every loaded file with its changes line by line, as plain text, and links to the same file on GitHub.
- Questions for the review, each with the evidence at hand, and notes to edit and copy. Nothing is posted.
- An optional AI summary through the Phase 7 service. Possible concerns are titled "Worth checking, not confirmed", must cite a line, and open that line when selected.

## Decisions

- The page never calls a change correct, safe or approved. It says who approved, when that was for an older commit, and that a project can have rules GitHub does not show.
- When GitHub refuses either of its two ways to report checks, the checks are "Unavailable" rather than half counted.
- File kinds come from paths alone, and the page says so.

## Evidence

Live, as a guest, on 2026-12-28:

| Pull request                         | Result                                                                                                                         | Time  |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ | ----- |
| vitejs/vite 24618, open              | 29 added, 1 removed, 2 files, 13 checks passed, 4 skipped, one approval. Lines, files, conflicts and review match GitHub's API | 2.7 s |
| pallets/flask 5812, merged           | 36 files, closes #5639, no checks listed, 3 files cut and marked                                                               | 1.6 s |
| astral-sh/ruff 29817, draft and huge | 1,040 files: 300 loaded, 177 of them incomplete, and both are said; 2 of 85 checks did not pass                                | 2.8 s |
| torvalds/linux 1                     | "No public data for this page"                                                                                                 | 0.4 s |

With stand-ins for GitHub and the AI provider: hostile text in a change stays text, a binary, a rename and a missing patch are explained, refused checks are not guessed, and a concern without a line is removed. The accessibility scan passed in light and dark. Both themes were inspected at 1280 and 380 pixels. Screenshots: [live](images/phase-8-review-live.png), taken before the notes moved to the left column, and [with a stand-in answer, dark](images/phase-8-review-dark-stand-in.png).

| Check              | Result                                                                             |
| ------------------ | ---------------------------------------------------------------------------------- |
| Local checks       | 183 unit, 59 browser and 111 service tests, format, lint, types, dependency audits |
| Package            | 608,508 bytes (584,980 before); no new permission                                  |
| Requests to GitHub | 6, or 8 for 300 files                                                              |

## Not verified

- Real AI answers, and the page with a real connected account. Whether GitHub answers `check-runs` for a token without permissions is documented for public repositories but was not tried; if it refuses, the page shows "Unavailable".

## Known limits

- Up to 300 files, 12,000 characters per file, and the newest 100 checks are read.
- Issues linked only in GitHub's sidebar are not listed, because the REST API does not give them.

## Commit and hosted CI

`d7bc2aa1526c6209dd3529725b40fb53d82f7dfe`: [all three jobs passed](https://github.com/YushBytes/OpenSource-Lens/actions/runs/52260783846).
