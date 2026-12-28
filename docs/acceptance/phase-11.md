# Phase 11: Scalability and release readiness

**Result: READY, NOT PUBLISHED.** Everything that can be checked without spending money, publishing or using someone's account passes. The remaining gates are in the [final handoff](final-handoff.md).

## Found and fixed

| Problem                                                                                                                                                                                  | Fix                                                                                          |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Saved copies of GitHub's answers could reach the browser's 10 MB limit. In a test, the browser refused to store anything after 55 answers of 190 kB, and each new page would have failed | A total limit of 5 million characters, and a page no longer fails when a copy cannot be kept |
| A GitHub token whose encryption key was removed stopped the service from revoking the other expired ones, and caused an internal error for its owner                                     | It is skipped, and its owner is asked to connect again                                       |
| The Saved page needed 1.0 s to open with 500 repositories                                                                                                                                | Long lists open in parts: 0.28 s                                                             |
| The AI evaluation covered issues only                                                                                                                                                    | It now covers changes and portfolios too, 8 cases in all                                     |

## Measurements

On the development laptop, 2026-12-28, with the production build and no network:

| Page                                            | Empty | Full lists   | Full lists, processor slowed 6 times |
| ----------------------------------------------- | ----- | ------------ | ------------------------------------ |
| Saved                                           | 79 ms | 281 ms       | 1,655 ms                             |
| Inbox                                           | 74 ms | 166 ms       | 942 ms                               |
| Settings                                        | 83 ms | 97 ms        | 494 ms                               |
| Inbox, after the browser had stopped the worker | 90 ms | not measured | not measured                         |

Full lists means 500 repositories, 1,000 issues, 50 watched items and 200 changes: 1.2 MB of the 10 MB that the browser allows. Pages used 4 to 6 MB of memory.

| Sign-in service, one process, 100,000 sessions, stand-in for GitHub | Per second | Median | 95%    |
| ------------------------------------------------------------------- | ---------- | ------ | ------ |
| 1 request at a time                                                 | 88         | 11 ms  | 14 ms  |
| 10 at a time                                                        | 209        | 43 ms  | 70 ms  |
| 50 at a time                                                        | 202        | 225 ms | 404 ms |

No request failed. The database uses its indexes to find a session and to remove expired ones.

| Package | Phase 7 | Phase 8 | Phase 9 | Phase 10 | Phase 11 | Limit   |
| ------- | ------- | ------- | ------- | -------- | -------- | ------- |
| Bytes   | 584,980 | 608,508 | 628,161 | 651,947  | 652,082  | 700,000 |

## Rehearsed

- Database: upgrade, downgrade and upgrade again; a backup restored after a table was dropped.
- Key rotation: a session kept working after a new key was added, and ended cleanly when the old key was removed.
- A clean clone gave the same package as the working folder, SHA-256 `1c4cac1e…9ede2174`, and passed every check.

## Reviewed

- **Secrets:** the values in the local configuration appear nowhere in the Git history, and neither does any known form of token or key. The values were compared without being printed.
- **Access:** the package check and a browser test allow exactly the documented permissions. The content policy allows scripts from the package only.
- **Service:** GitHub requests are limited to an allowlist of read-only public endpoints. Logs hold route templates, never addresses.
- **Several processes:** limits per minute are counted in memory, so the guide requires one container. AI requests per day are counted in the database.
- **Licenses:** all dependencies have permissive licenses, except `certifi` under MPL-2.0, which the service uses unchanged. Bills of materials can be made with two commands in the [release guide](../release/RELEASE.md).
- **Dependencies:** no known vulnerabilities on the day of the check.

## Local checks

205 unit, 66 browser and 114 service tests, format, lint, types, both dependency audits, and the package check, for version 0.7.0.

## Not verified

- A real deployment, a store installation, answers and cost of a real AI model, and Phases 3 to 11 with a live connected account.
- Chrome 123, the oldest version that the manifest allows. Tests ran only in the current Chromium.
- Firefox, Safari, macOS and Linux desktops. CI runs the tests on Linux.
- Long use over days.

## Commit and hosted CI

`33e83dca7d8dd5927f2bba57fee0dd329a1f269b`: all three jobs passed in [run 52271692298](https://github.com/YushBytes/OpenSource-Lens/actions/runs/52271692298).
