# Phase 5: Contribution tracking

**Result: PASS.** The live check with a signed-in account is left for the owner.

## Delivered

- An Activity page for any public GitHub username. A connected person sees a button for their own account; nothing loads until someone asks.
- Pull requests opened, merged, open and closed unmerged, issues opened, and other people's pull requests reviewed, over 30 days, 90 days, 12 months or a calendar year.
- Repositories grouped into other people's projects, own projects and forks. Selecting one filters the chart and timeline.
- Personal goals, kept in the browser per account, with undo.
- Export to CSV and JSON, with sources and coverage. No new permission.
- A link from GitHub profiles in the popup and side panel.

## Decisions

- Work is counted by the date an issue or pull request was opened, because GitHub's search does not say when a review was made. The page says so.
- No lifetime total, score, streak or comparison between people.
- Goals show progress only when the loaded data reaches back to their start.
- CSV cells that a spreadsheet would run as a formula are made plain text.

## Evidence

Live, as a guest, on 2026-12-28. The totals were compared with separate requests to GitHub.

| Check                                    | Page                                                  | GitHub directly |
| ---------------------------------------- | ----------------------------------------------------- | --------------- |
| sindresorhus, 12 months, opened          | 1,015, with the newest 200 loaded and labeled as such | 1,015           |
| sindresorhus, closed unmerged in the 200 | 0                                                     | 0               |
| BurntSushi, 90 days, merged              | 105 of 115                                            | 105             |
| An account that does not exist           | "GitHub has no account named", 0.8 s                  | 404             |

Loading took 3.2 s and 5.2 s for the two accounts, and 0.8 s from the cache. A guest visit uses 4 to 8 of GitHub's 10 searches a minute.

Fixture tests cover an account without work, duplicates, more results than are loaded, failure of some or all searches, days that start at local midnight, forks, unknown repositories, goals per account, and export. Local run: 151 unit, 51 browser and 73 service tests passed.

Screenshots, live data: [light](images/phase-5-activity.png), [dark](images/phase-5-activity-dark.png).

## Known limits

- GitHub's search leaves out private work, commits without a pull request, and deleted repositories.
- Guests see states for the newest 200 of each kind, connected accounts for 500. Shorter periods show everything.
- Details are loaded for the 48 busiest repositories. The rest are listed without a language.
- A renamed repository appears under the name GitHub's search returns now.

## Commit and hosted CI

Commit `3772874fbd8476c9f18db48ce78f744be4b527a3`. All three hosted jobs passed: [run 52253406734](https://github.com/YushBytes/OpenSource-Lens/actions/runs/52253406734).
