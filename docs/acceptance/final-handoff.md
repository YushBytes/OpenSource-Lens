# Final handoff, Phases 3 to 11

> A record of version 0.7.0. The [pre-release report](pre-release.md) for 0.7.1 replaces it.

Written on 2026-12-28 for version 0.7.0. **Nothing has been published, deployed or bought.** The extension is not in any store, and there is no hosted sign-in service.

## Verdicts

| Phase                                     | Verdict              | What is missing                                      |
| ----------------------------------------- | -------------------- | ---------------------------------------------------- |
| [3 Repository intelligence](phase-3.md)   | PASS                 | A look with your connected account                   |
| [4 Issue matching](phase-4.md)            | PASS                 | A look with your connected account                   |
| [5 Contribution tracking](phase-5.md)     | PASS                 | A look with your connected account                   |
| [6 MVP release](phase-6.md)               | READY, NOT PUBLISHED | Your decisions below                                 |
| [7 AI contribution mentor](phase-7.md)    | PARTIAL              | Answers from a real model. Everything else is tested |
| [8 Pull request intelligence](phase-8.md) | PARTIAL              | The same                                             |
| [9 Career intelligence](phase-9.md)       | PARTIAL              | The same                                             |
| [10 Notifications](phase-10.md)           | PASS                 | A look with your connected account                   |
| [11 Release readiness](phase-11.md)       | READY, NOT PUBLISHED | Your decisions below                                 |

## Start it

1. `docker compose up -d` in the project folder starts the sign-in service. `http://localhost:8321/health` should answer `{"status":"ok"}`. Guests do not need it.
2. Open `chrome://extensions`, turn on **Developer mode**, select **Load unpacked** and choose `.output/chrome-mv3`. If it is already loaded, select its reload button.
3. `docker compose stop` stops the service.

To build again: `npm ci`, then `npm run package`. The ZIP, its checksum and the bills of materials are in `.output/release`.

## What only you can do

**1. Look at it with your account (about 15 minutes).** Open Settings and connect GitHub. Then check:

- Settings shows a limit of 5,000 requests.
- Discover, Issues, Research, Plan and Review work for a project you know.
- Activity shows your own work, and Write a portfolio describes it correctly.
- Watch a pull request, choose a pace in the Inbox, and allow notifications when the browser asks.
- Disconnect. The guest's lists are back.

**2. Decide about AI (costs money).** Without it, everything else works. To try it:

1. Create a key in the [Claude Console](https://platform.claude.com/settings/keys) and set a spending limit there. The default model, Claude Opus 5.6, requires 30-day data retention.
2. Add `LENS_AI_PROVIDER=anthropic` and `LENS_AI_API_KEY=<your key>` to `backend/.env`.
3. In `backend/`, run `uv run python -m evals.mentor`. It sends 8 short requests and says what is wrong with each answer.
4. Run `docker compose up -d --build api`, then try Plan, Review and Portfolio.

If the model declines a request for safety reasons, the provider answers with another of its models. This is turned on, and the page names the model that answered.

**3. Publish, if you want to.** Follow the [release guide](../release/RELEASE.md). In short: register as a store developer (a one-time fee), choose a host name, make the store package, [deploy the service](../release/DEPLOYMENT.md) with a new GitHub App (a monthly server cost), confirm the [listing](../release/STORE_LISTING.md) and the [privacy policy](../../PRIVACY.md) as your own statements, and submit.

**4. Small things.**

- Two merge commits made on GitHub's website carry a private email address of yours, and they are public. To prevent more, turn on **Keep my email addresses private** in [GitHub's email settings](https://github.com/settings/emails). Removing it from old commits would mean rewriting the history of `main`, which was not done.
- Two Dependabot pull requests are open. [Python 3.15](https://github.com/YushBytes/OpenSource-Lens/pull/3) fails one check, so do not merge it yet. [Node types 26](https://github.com/YushBytes/OpenSource-Lens/pull/1) is ahead of the Node.js 24 that the project uses, so it can wait.
- `CLAUDE.md` still says that only Phases 0 to 2 are complete.

## Known limits

- Tested in the current Chromium only. Firefox and Safari are not supported.
- As a guest, GitHub allows 60 requests an hour. A few research pages use that up.
- Lists stay in one browser and are not synchronized.
- The service must run as a single process.
- Watching needs an open browser.
