# Audit and final improvements, version 0.8.1

2027-01-02, starting from commit `b6a3978` (0.8.0). **Nothing is published, uploaded, deployed or bought, and no paid AI request was made.** Nothing was posted on GitHub.

## Findings

| Priority | Found                                                                                                      | Result                                                                                                          |
| -------- | ---------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| P0       | None                                                                                                       |                                                                                                                 |
| P1       | Every package pointed at `localhost` or needed a hosted service, and offered a sign-in that could not work | `npm run package -- --guest` makes one without sign-in, without `identity`, and with GitHub as its only address |
| P2       | "Dependency Dashboard", a list kept by bots, ranked at the top of Issues                                   | Left out, with a test and a line in the [method](../RECOMMENDATIONS.md#issues)                                  |
| P2       | Plan told people to ask for an issue that was already closed                                               | It says first that the issue is closed                                                                          |
| P2       | An archived project offered **Find an issue**, which leads to an empty list                                | Not offered                                                                                                     |
| P2       | "Merged: under 1%" when nothing was merged                                                                 | 0%                                                                                                              |
| P3       | "No standard license" covered both an unknown and a missing license                                        | Two different texts                                                                                             |
| P3       | "No pull request has been closed here" for a project where GitHub shows no pull requests at all            | Says so                                                                                                         |
| P3       | README, listing, screenshots and the GitHub description were behind the product                            | Rewritten, with new screenshots and a demo                                                                      |

Left alone on purpose: issues that only track other issues, and old issues when "Any time" is chosen. Their titles and ages are visible, and a rule that guesses would hide real work. No part of the architecture changed.

## With the real GitHub

Public data only. Most requests were passed on by the `gh` command line, to stay clear of the guest limit. In Chrome they went out directly, as a real guest's do.

- **Recommendations:** five profiles: TypeScript with accessibility, Rust and Zig with compilers, Python with data visualization, Haskell and Elixir, and COBOL with blockchain. They found 131, 119, 122, 77 and 2 candidates. The results fit, had no duplicates, and ranged from 12 to 24,600 stars. Two honest results for COBOL are better than padding.
- **Repositories:** `microsoft/vscode`, `torvalds/linux`, `atom/atom` (archived), `octocat/Hello-World` (inactive, no guide or license), `facebook/jest` (moved to another name), a small new one, a fork without issues, and one that does not exist. Missing, unavailable and turned off stayed different things.
- **Issues:** assigned, offered in comments, linked to pull requests, four years old, recently closed, closed and locked, 187 events long, and missing. Each was described correctly, apart from the closed one in the table above.
- **Pull requests:** open, merged with 94 files, draft with running checks, closed without merging, and missing.
- **Contributions:** for a public maintainer's past 12 months, the page said 146 pull requests, 143 merged and 37 issues. GitHub's own search gave the same numbers.

## Browsers

The guest build in new, temporary profiles on Windows:

| Browser        | Version        | Path from preferences to plan, saved items after a restart, deletion | Toolbar popup and docked side panel |
| -------------- | -------------- | -------------------------------------------------------------------- | ----------------------------------- |
| Google Chrome  | 159.0.8154.113 | Passed, directly against GitHub, 21 requests                         | Passed                              |
| Microsoft Edge | 159.0.4402.78  | Passed                                                               | Passed                              |
| Brave          | 159.1.101.68   | Passed                                                               | Passed                              |

Not tried in them: system notifications, checks over hours, and an update from the store.

Offline, a server error, a broken answer, an unexpected answer and a used-up limit each gave a clear message on Research, Search, Issue and Activity. Those answers were simulated.

## AI

Twelve evaluation cases exist now, four of them from real public issues. They ran on a small free model on this computer. It passed 1 of 12, followed neither planted instruction, and is not good enough to use. See [the results](../AI_PROVIDERS.md#evaluation). **The recommended model is still not judged.** The owner can do that with a key and at most $0.18.

## Sign-in and security

The service did not change, apart from its evaluation cases. Sign-in was checked by the browser and service tests, and by the [rehearsal for 0.8.0](release-candidate-0.8.0.md). It was not repeated with a real account.

Both dependency audits found nothing. The guest package holds no secret, token, local path, source map or sign-in address, and its content policy allows `api.github.com` and GitHub's profile pictures.

## Speed

The package of 0.8.0, rebuilt from its commit with the recorded checksum, and the new guest package got the same replayed answers, 150 ms each. Median of three, in milliseconds:

| Page                   | 0.8.0 | 0.8.1 guest |
| ---------------------- | ----- | ----------- |
| Popup, before its data | 95    | 84          |
| Discover               | 355   | 368         |
| Search                 | 366   | 362         |
| Issues, one repository | 413   | 459         |
| Research               | 565   | 539         |
| Issue                  | 625   | 618         |
| Plan, after its issue  | 305   | 304         |
| Activity, 30 days      | 474   | 471         |

These differences are noise. Nothing was slow enough to change. The workspace uses 5.8 MB of memory for its scripts in both.

## Checks

287 unit and 132 service tests, format, lint, types, both audits and the package checks passed on this computer. Of 71 browser tests, 69 passed here, one of them only when run again without other work on the computer. The two that save a file could not finish, because **no** download finished on this computer that day, not even from an empty page in Chrome without the extension. Its drive was full to 3.7 GB. Hosted CI runs all 71: see the run for the commit that adds this page.

## Package

`.output/release/opensource-lens-0.8.1-guest.zip`, 239,700 bytes, SHA-256 `39e835de37e589fb1500ae44eee1d3acecfe31995bcc6624ff6b9a891ec7f21e`. CI builds it too.

## Try it yourself

The guest build has its own ID, so it does not touch the data of an extension that is already loaded.

- [ ] Load `.output/guest/chrome-mv3` as the [README](../../README.md#install-the-guest-version) describes. The welcome page opens once and mentions no account.
- [ ] Choose interests. Do the projects suit you, and are the reasons true?
- [ ] Open **Issues**, select **Check activity**, and compare one result with GitHub.
- [ ] Open **Plan the work** and follow two source links.
- [ ] On any GitHub repository, open the toolbar popup, then **Open full details**.
- [ ] Look up your own name in **Activity**.
- [ ] Save something, restart the browser, and find it again.
- [ ] Switch to the dark theme.
- [ ] Remove the extension when you are done, or keep it.

## Open steps for the owner

1. Decide whether to publish the guest version, and follow the [release guide](../release/RELEASE.md#publish-the-guest-version-first-owner). It costs the store's one-time fee.
2. Approve the [listing](../release/STORE_LISTING.md) and the [privacy policy](../../PRIVACY.md).
3. Optional, later: a host for the sign-in service, and a paid evaluation of the AI model.
