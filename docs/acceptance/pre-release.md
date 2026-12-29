# Pre-release acceptance, version 0.7.1

2026-12-28. **Result: all three manual Chrome checks passed on 0.7.1. Production deployment, store submission and optional live AI evaluation remain open. Nothing is published, deployed or bought, and no paid AI request was made.**

Version 0.7.2 changes only the toolbar icon and has [its own record](toolbar-icon-0.7.2.md). Version 0.8.0 repairs [the way to a first contribution](first-contribution-0.8.0.md). The [release candidate report](release-candidate-0.8.0.md) is the latest and has the current list of open steps. Everything below is about 0.7.1 unless it says otherwise.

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

For the 0.7.0 timer check, the remembered state was set back in time so that the next live GitHub response contained changes. The owner separately verified a desktop notification by hand on 0.7.1.

## Manual Chrome checks on 0.7.1

| Check                              | Result | Evidence                                                                                                            |
| ---------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------- |
| Toolbar popup                      | PASS   | The owner's screenshot shows **This page** displaying `YushBytes/OpenSource-Lens` from the active GitHub tab.       |
| Docked side panel                  | PASS   | The owner's screenshot shows the docked panel displaying `idaholab/MontePy #106`, matching the active GitHub issue. |
| Desktop delivery and click-through | PASS   | The owner saw the test alert and confirmed that clicking it opened the OpenSource Lens Inbox in a new tab.          |

The desktop alert was triggered by hand through the extension's notification API. It verified desktop delivery and click-through only, not a scheduled check. The timer and live GitHub change detection were tested separately, on 0.7.0, in the connected-account check above.

## Found and fixed

| Problem                                                                                                                       | Fix                                                    |
| ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| Leaving a page within about a second of **Watch** cancelled the first look. Changes before the next check were then missed    | The first look goes on. A test fails without the fix   |
| The production proxy refused requests over 64 kB, which a large review can exceed. It would have failed only after deployment | 256 kB, and the service itself refuses more            |
| A plan could contain more parts or text than the service accepts                                                              | Sources are fitted, and the page says what is left out |
| Text in scripts such as Chinese costs several times as much as its length suggests                                            | Limits count bytes too                                 |
| Saved said "Nothing saved yet" to someone who had saved only issues                                                           | It opens on Issues                                     |

Automated browser tests cover these fixes. A connected-account smoke test on 0.7.1 also confirmed that the first watch check finished after leaving the page and that Saved opened on Issues for an issue-only collection. Source trimming and the production proxy size limit were covered by automated checks.

## AI

The [comparison](../AI_PROVIDERS.md) recommends Claude Haiku 5.5. Costs are limited to $1 a day and $10 a month for everyone together, and 10 requests a day per account. The most that a request can cost is reserved before it is sent. A refusal is final: the fallback to another model was removed. Quality, speed and typical cost are not measured.

## Oldest Chrome version

It was 123 and never tested. It is now 159, the oldest version available here. All 67 browser tests passed on Chromium 159.0.8154.6 and 161.

## Local checks

206 unit, 67 browser and 124 service tests, format, lint, types, both dependency audits, and the package check. Package: 652,789 bytes.

## What only the owner can do

In this order:

1. **Decide about AI.** Leave it off, or create a key in the [Claude Console](https://platform.claude.com/settings/keys) with a spending limit and approve the evaluation: 8 requests, at most $0.12.
2. **Register as a Chrome Web Store developer** if you want to publish. Registration has a one-time fee. Review and approve the [listing](../release/STORE_LISTING.md) and [privacy policy](../../PRIVACY.md).
3. **Choose a hostname and hosting for the sign-in service**, create the production GitHub App, and approve deployment. Follow the [deployment guide](../release/DEPLOYMENT.md).
4. **Test the store package against the deployed service**, then submit it when ready. Follow the [release guide](../release/RELEASE.md).

## Not verified

- Answers from a real AI model.
- A real deployment and a store installation.
- Edge, Brave and other Chromium browsers, macOS, and use over several days.

## Commit and hosted CI

The 0.7.1 build: `943ead82b9de5e5c194b871e97480a3f6d88f971`. All three jobs passed in [run 52277487731](https://github.com/YushBytes/OpenSource-Lens/actions/runs/52277487731). Package SHA-256: `1037a5fe116678245cd06fb597261c664eecccfb1fd8d6e08a49691f0d814827`.

Later commits up to `4de87c795fa51ee5c454310b9a143c39bd7e0665` changed only this report and tests. All three jobs passed there too, in [run 52279840501](https://github.com/YushBytes/OpenSource-Lens/actions/runs/52279840501).
