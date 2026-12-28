# Phase 3: Repository intelligence

**Result: PASS**, except for one signed-in live check listed under known limits.

## Delivered

- A Research page in the workspace, opened by name or address, from every repository card, and from the side panel.
- The project's purpose quoted from its README, each quotation linked to its line.
- A checklist: contributing guide, code of conduct, templates, automated checks and license. Subjects the guide mentions are found by keyword and quoted with their line.
- Weekly commits for a year, the latest releases, how the latest 30 closed pull requests ended, and open issues labeled for newcomers.
- Notices for renamed, archived, forked and empty repositories. "Not found" and "Unavailable" are kept apart.

## Decisions

- Documents are shown as plain text, not rendered Markdown. This removes a whole class of injection risk and needs no sanitizer.
- Statements about pull requests give the sample, the count and the definition of "outside the team". There is no health or friendliness score.
- No new permission, dependency or stored data.

## Evidence

| Check                                     | Result                                                                                                        |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Live, guest: withastro/astro              | Complete in 2.8 s                                                                                             |
| Live, guest: BurntSushi/ripgrep           | Complete in 2.0 s                                                                                             |
| Live, guest: facebook/jest                | Rename to jestjs/jest detected, 2.9 s                                                                         |
| Live, guest: atom/atom                    | Archived state shown, 1.5 s                                                                                   |
| Requests for one report                   | 10 core and 1 search, measured from GitHub's own counter (14 for the renamed repository because of redirects) |
| Fixture: empty, partial, missing, hostile | Pass in the browser suite                                                                                     |
| Accessibility (axe)                       | No violations in light, dark and at 360px                                                                     |
| Extension bundle                          | 483 kB, was 459 kB                                                                                            |

Screenshots, live data: [ripgrep, dark](images/phase-3-research-dark.png), [jest, narrow](images/phase-3-research-mobile.png).

## Security

- The proxy allowlist gained `readme`, `releases`, `stats/participation`, `contents/{file}` and `search/issues`. File paths cannot climb, end early or carry a query, and blocked examples are tested.
- Testing with hostile input found that a crafted README could stall the service worker for 29 seconds. Input is now bounded, and the same test takes under 0.1 seconds.

## Known limits

- A guest can open about six reports an hour, because GitHub allows guests 60 requests.
- GitHub sometimes needs a moment to count commits. The page then says so and offers a refresh.
- Requirements are recognized in English only.
- Not checked with a live signed-in account. The same requests pass through the sign-in service in the backend tests.

## Commit and hosted CI

Commit `c70c57b3995038d33d44c6c76fe0e851e8b10157`. All three hosted jobs passed: [run 52248410866](https://github.com/YushBytes/OpenSource-Lens/actions/runs/52248410866).
