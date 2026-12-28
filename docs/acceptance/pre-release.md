# Pre-release acceptance, version 0.7.1

2026-12-28. **Result: ready for the owner's decisions. Nothing is published, deployed or bought, and no paid AI request was made.**

## With the owner's connected account

The owner signed in to GitHub in a separate browser window with version 0.7.0. Every GitHub request went through the sign-in service and none directly. No GitHub token was found in the extension's storage, and no page reported an error.

| Feature                 | Result                                                                                                            |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Limits                  | 5,000 requests an hour and 30 searches a minute                                                                   |
| Repository intelligence | vitejs/vite, 22 requests, 2.2 s                                                                                   |
| Matching                | 135 repositories from the preferences, and 26 issues shown of 297, each with reasons                              |
| Issue, plan and review  | BurntSushi/ripgrep 2095, pallets/flask 5815 and vitejs/vite 24618, 1.6 to 2.1 s each                              |
| Contribution tracking   | 6 pull requests opened and 5 merged in 12 months, no issues. The same as GitHub's own search                      |
| Portfolio               | Projects, languages and numbers match the activity. It tells own projects from those of others                    |
| Notifications           | The owner allowed them in the browser's own question. A real timer then found 2 changes and showed a notification |

For the last check, the remembered state was set back in time, so that the next real answer contained changes. Clicking a notification was tested with a scripted click, not by hand.

## Found and fixed

| Problem                                                                                                                       | Fix                                                    |
| ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| Leaving a page within about a second of **Watch** cancelled the first look. Changes before the next check were then missed    | The first look goes on. A test fails without the fix   |
| The production proxy refused requests over 64 kB, which a large review can exceed. It would have failed only after deployment | 256 kB, and the service itself refuses more            |
| A plan could contain more parts or text than the service accepts                                                              | Sources are fitted, and the page says what is left out |
| Text in scripts such as Chinese costs several times as much as its length suggests                                            | Limits count bytes too                                 |
| Saved said "Nothing saved yet" to someone who had saved only issues                                                           | It opens on Issues                                     |

These fixes were tested in the automated browser tests, not again with the connected account.

## AI

The [comparison](../AI_PROVIDERS.md) recommends Claude Haiku 5.5. Costs are limited to $1 a day and $10 a month for everyone together, and 10 requests a day per account. The most that a request can cost is reserved before it is sent. A refusal is final: the fallback to another model was removed. Quality, speed and typical cost are not measured.

## Oldest Chrome version

It was 123 and never tested. It is now 159, the oldest version available here. All 67 browser tests passed on Chromium 159.0.8154.6 and 161.

## Local checks

206 unit, 67 browser and 124 service tests, format, lint, types, both dependency audits, and the package check. Package: 652,789 bytes.

## What only the owner can do

In this order:

1. **Review the application** and say what should change.
2. **Decide about AI.** Leave it off, or create a key in the [Claude Console](https://platform.claude.com/settings/keys) with a spending limit and approve the evaluation: 8 requests, at most $0.12.
3. **Register as a Chrome Web Store developer**, which costs a one-time fee, and confirm the [listing](../release/STORE_LISTING.md) and the [privacy policy](../../PRIVACY.md) as your own statements.
4. **Choose a host name and a server**, which costs money every month, create the production GitHub App, and approve the deployment. See the [deployment guide](../release/DEPLOYMENT.md).
5. **Test the store package against the deployed service** with the steps in the [release guide](../release/RELEASE.md), then submit it.

## Not verified

- Answers from a real AI model.
- A real deployment and a store installation.
- Edge, Brave and other Chromium browsers, macOS, and use over several days.

## Commit and hosted CI

`943ead82b9de5e5c194b871e97480a3f6d88f971`: all three jobs passed in [run 52277487731](https://github.com/YushBytes/OpenSource-Lens/actions/runs/52277487731).
