# Phase 10: Notifications and retention

**Result: PASS.** Watching works with live GitHub data, a real browser timer and a real browser notification. A connected account was tested only against the stand-in for GitHub.

## Delivered

- A **Watch** button on repositories, issues and pull requests, and an Inbox behind the bell at the top of the workspace.
- Changes that are reported: releases and new issues for newcomers in a repository; closing, reopening, assignment and comments on an issue; status, new commits and comments on a pull request; and that something is no longer available.
- Read and unread, mute, stop, renew after 90 days, remove read ones, and one control that turns everything off and deletes it.
- Optional automatic checks, about every 3 hours or once a day, optional browser notifications, and quiet hours in local time.

## Decisions

- Off by default in three steps: nothing is watched until asked, nothing runs in the background until a pace is chosen, and notifications need the browser's own permission.
- `alarms` is a required permission. It shows no warning, and it does nothing until a pace is chosen. `notifications` is optional, and is given back when watching is deleted.
- The first look only remembers, so starting to watch never causes old news.
- A look and its changes are saved in one write, and each change is named after its source on GitHub. A stopped worker neither loses nor repeats a change.
- One notification for everything new, never one per change. What someone finds by checking by hand is not repeated.
- Checks run only for the current account and leave 20 requests of GitHub's limit for browsing.

## Evidence

Live, as a guest, on 2026-12-28, with vitejs/vite and its pull request 24618. The production build ran with `notifications` granted in a copy of its manifest, because no test can press the browser's own button. The remembered state was set back in time, so that the next real answers contained changes.

| Check                              | Result                                                                                            |
| ---------------------------------- | ------------------------------------------------------------------------------------------------- |
| Real timer, check and notification | 4 changes found and 1 notification shown, 3.9 s after the timer was set, including 3 s of waiting |
| Releases                           | v8.5.0-beta.0 and v8.4.6 with their real dates                                                    |
| GitHub's limit was used up         | Nothing was reported and nothing was invented                                                     |
| Restart of the browser             | The timer was there again                                                                         |
| Click on a notification            | The browser's click event, sent by a script, opened the Inbox                                     |
| Cost                               | One request per item, and one search for up to 24 repositories                                    |

Screenshots: [light](images/phase-10-inbox-live.png) and [dark](images/phase-10-inbox-dark-live.png).

With a simulated clock: first look, each kind of change once, late search results, missing items, saved copies, the limit per check, account change during a check, mute, expiry, growing pauses after failures, GitHub's limit, quiet hours across midnight, missing permission, and deletion during a check. In the browser: watching, reload, timers appearing and disappearing, refused notifications at phone width, separate lists for guest and account, and the accessibility scan in both themes.

| Check        | Result                                                                             |
| ------------ | ---------------------------------------------------------------------------------- |
| Local checks | 205 unit, 66 browser and 114 service tests, format, lint, types, dependency audits |
| Package      | 651,947 bytes (628,161 before)                                                     |

## Not verified

- Pressing **Allow** in the browser's own question.
- Checks over several real hours.
- A real connected account.

## Known limits

- Checks need an open browser. There is no push service, so nothing arrives at once.
- Comments are counted, not quoted. If one is deleted and another added between two checks, neither is reported.
- Issues for newcomers are those labeled "good first issue" or "help wanted".

## Commit and hosted CI

`540f55aa73245c64faba7e9785d9e47446a1d15d`: all three jobs passed in [run 52267238049](https://github.com/YushBytes/OpenSource-Lens/actions/runs/52267238049).
