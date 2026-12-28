# Phase 4: Intelligent issue matching

**Result: PASS.** Optional AI help for issues arrives with the shared provider interface in Phase 7.

## Delivered

- An Issues page that searches recommended repositories, saved repositories, one repository or all of GitHub, by words, labels, language, assignment, status and age. Filters live in the address.
- Deterministic ranking with the reason for every match, documented in [How recommendations work](../RECOMMENDATIONS.md#issues).
- An Issue page: the description as plain text, whether it is free to take (assignee, linked pull requests, offers in comments), what the contributing guide asks for, and facts.
- Save, hide and undo, kept per account. Saved and hidden issues have their own tab in Saved.
- Links from the popup, side panel, Research page and Discover.

## Decisions

- One search covers 24 repositories. This was tested against GitHub, which rejects the parenthesized form its general search accepts.
- GitHub cannot filter issues by topic, so topics act through recommended repositories. The page says so.
- At most 3 issues per project under "Best match", with the number left out shown.

## Evidence

| Check                                                            | Result                                                      |
| ---------------------------------------------------------------- | ----------------------------------------------------------- |
| Live, guest: recommended scope for a Rust and TypeScript profile | 615 matches in 24 repositories, 22 shown, 3.3 s, 5 searches |
| Live, guest: all of GitHub, Python, `documentation`, "typo"      | 4,711 matches, 1.8 s, 1 search                              |
| Live, guest: BurntSushi/ripgrep issue 2095                       | Closed state and 3 linked pull requests, one merged, 1.4 s  |
| Same order after a reload                                        | Pass in the browser suite                                   |
| Pull requests, duplicates, hidden issues, repeats                | Excluded, in unit and browser tests                         |
| Accessibility (axe)                                              | No violations in light, dark and at 360px                   |

Screenshots, live data: [results](images/phase-4-issues.png), [one issue, dark](images/phase-4-issue-dark.png).

## Found by live checks

- `priority:medium` was read as a difficulty. Medium now counts only next to a word about difficulty.
- Angle brackets inside inline code were removed as if they were markup. They are now shown as written.

## Known limits

- Guests get 10 searches a minute. A first visit to recommended issues uses 5.
- For issues with more than 200 events, only the first and last 100 are read. The page says so.
- Offers and requests for help are recognized in English only.
- Not checked with a live signed-in account. The new endpoints are covered by the service's allowlist tests.

## Commit and hosted CI

Commit `e9541b95e62289955cef06cfab6fcd161c30c803`. All three hosted jobs passed: [run 52251940567](https://github.com/YushBytes/OpenSource-Lens/actions/runs/52251940567).
