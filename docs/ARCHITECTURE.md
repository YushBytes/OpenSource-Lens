# Architecture

OpenSource Lens is extension-first. Guests need only the browser. A small service exists for one reason: signing in to GitHub requires a client secret, and an extension cannot keep one.

```text
Popup, side panel, workspace, welcome
        | validated messages, one port per request
Service worker: GitHub client, cache, library, session
        |                               |
        | guest                         | connected
        v                               v
api.github.com   <---------   Sign-in service (FastAPI) --- PostgreSQL
```

## Extension

```text
src/
  entrypoints/   background, popup, sidepanel, dashboard, options and welcome. Thin shells.
  ui/            Shared React components and hooks.
    workspace/   The full-page interface, used by dashboard and options.
  lib/           Framework-free logic, with unit tests beside the code.
    github/      The only code that talks to GitHub: client, schemas, pages, search.
  assets/        Design tokens and the source of the logo.
e2e/             Browser tests, and a local stand-in for GitHub.
```

- `src/lib` must not import from `src/ui` or `src/entrypoints`, or use React.
- Interface code never calls GitHub. It sends a message, and the service worker answers.
- The service worker keeps nothing in memory that it cannot lose, because the browser stops it when idle.
- Closing a page or navigating away closes its port, which cancels the request.

**Page detection.** The extension reads the address of GitHub tabs through the browser's tab events. Those events also fire for GitHub's in-page navigation, so no content script is needed and nothing runs inside GitHub's pages.

**GitHub client.** Responses are validated and reduced to the fields we show before they are cached. The client handles timeouts, retries for server errors, pagination, `ETag` revalidation and rate limits. When GitHub cannot be reached it returns the saved copy, marked with the reason. Identical requests made at the same time share one answer, which is cancelled only when nobody waits for it.

**Research.** The Research page reads one repository in depth (`src/lib/github/research.ts`): README, contributing guide, releases, weekly commits, closed pull requests, the `.github` folder and issues for newcomers. It asks for the repository first, so a wrong name costs four requests, and it uses the name GitHub answers with, so a renamed repository works. A full report costs 10 core requests and one search. The slow-moving parts are reused for an hour. Each part reports `none` when GitHub said it does not exist, and `unavailable` when GitHub did not answer.

**Documents.** `src/lib/markdown.ts` turns a README or guide into plain text blocks with their line numbers. It never produces HTML. The interface quotes blocks and links each one to its line on GitHub. Input is cut to 100,000 characters, and each block to 1,000, so hostile text cannot stall the service worker.

**Search.** Filters live in the workspace address, so Back, Reload and links from other surfaces work. `src/lib/github/search.ts` checks them and builds the GitHub query. The interface waits for a pause of 400ms before it searches. GitHub counts searches in their own per-minute limit, so that limit is tracked apart from the hourly one. GitHub serves only the first 1,000 results of any search.

**Recommendations.** Deterministic and explained on every card. See [How recommendations work](RECOMMENDATIONS.md).

**Issues.** Issue filters live in the address, like repository search. GitHub reads several `repo:` words as "any of these", so 24 repositories cost one search and at most three searches run (`src/lib/github/issues.ts`). Pull requests are removed by address. Ranking is in `src/lib/match.ts`. An issue's brief costs up to 6 core requests: the issue, its repository, the first and last page of its timeline, and the contributing guide. **Check activity** on a card costs one or two, for the timeline. The list itself only looks at timelines that are already saved, through `peek`, which never asks GitHub. When the last page of a timeline fails, the first one is kept and marked as partial; when the first one fails, the whole check fails.

**Activity.** `src/lib/github/activity.ts` asks three searches about one person (pull requests opened, issues opened, pull requests reviewed), up to 200 results each for guests and 500 for connected accounts. One more search per 24 repositories, at most two, returns their IDs, languages and whether they are forks. Periods are whole days in the person's time zone. Every number says what it covers: totals come from GitHub, and states come from what was loaded. Goals show progress only over time that was loaded completely. Exports are made in the page and never uploaded.

**Plan.** `src/lib/github/plan.ts` collects what someone needs to start on an issue: its text, the latest comments by the team and the author, the contributing guide, the README and up to three files that the issue names. It uses up to 12 core requests, most of them shared with the issue page. Each source keeps its line numbers, and what was left out is listed. One of the requests lists the file names of the repository, so that only files that exist are suggested. Commands, files, stated acceptance criteria, open questions and a first plan come from these sources by fixed rules (`src/lib/starting.ts`), without AI. Commands are taken from the README and the guide only, never from an issue, and nothing runs them. The digest of the sources ties an AI request to exactly what was on the page.

**Review.** `src/lib/github/review.ts` reads one pull request: its files, commits, reviews and the checks on its newest commit, in 6 core requests plus one per further 100 files or reviews. It loads up to 300 files, 12,000 characters of each patch and 400,000 in all. Whether a patch is complete is told by counting its lines against the numbers GitHub gives. Checks count as known only when both of GitHub's ways to report them answered. The kind of a file comes from its path alone. The questions for a review carry evidence, never a verdict.

**Portfolio.** `src/lib/portfolio.ts` turns the same loaded report into evidence, next steps, a Markdown text and the numbered lines that an AI may get. It sends no request of its own. Suggestions are rules over what is known: a kind of work that is not completely loaded leads to no claim that there is none. The text always ends with its sources and limits, and titles from GitHub are escaped.

**Watching.** `src/lib/github/changes.ts` compares a watched item with what the last look remembered, and `src/lib/watch.ts` keeps the list, the changes and the schedule. An item costs one request per look, and up to 24 repositories share one search for new issues. The first look only remembers. A look and its changes are saved in one write, so a worker that is stopped neither loses nor repeats a change, and each change is named after its source on GitHub. A saved copy is never treated as news. The browser's timer exists only while someone wants automatic checks and has something to watch. Each check looks at what waited longest: up to 10 items as a guest and 40 with an account, leaving 20 requests for browsing.

**Library.** Preferences, goals, saved repositories and saved or hidden issues are in `storage.local`, one entry per account. Only the service worker writes them, one change at a time, and every open surface listens for changes. A saved repository is identified by its GitHub ID, so a rename does not create a duplicate. It keeps the details GitHub gave when it was saved.

## Sign-in service

```text
backend/app/
  auth.py            Sign-in, session and sign-out endpoints
  proxy.py           Read-only allowlist of GitHub endpoints
  mentor.py          Explains an issue with AI: limits, prompt and checks of the answer
  ai.py              The AI provider interface and its Anthropic adapter
  services.py        Rate limits, session lookup, expiry
  github.py          Calls to GitHub
  security.py        Hashing, proof keys, token encryption
  observability.py   Structured logs limited to safe fields
backend/migrations/  Alembic migrations
backend/evals/       Measures a real AI provider. Costs money, so it is run by hand
```

| Endpoint                    | Purpose                                                            |
| --------------------------- | ------------------------------------------------------------------ |
| `GET /health`               | Service and database status                                        |
| `GET /auth/github/start`    | Begin sign-in and redirect to GitHub                               |
| `GET /auth/github/callback` | Receive GitHub's answer and redirect to the extension              |
| `POST /auth/session`        | Swap a one-time code for a session                                 |
| `GET /auth/session`         | Read the current session                                           |
| `DELETE /auth/session`      | End the session and revoke the GitHub token                        |
| `GET /github/{path}`        | Read an allowed GitHub endpoint with the user's token              |
| `GET /mentor`               | Whether AI is available, from whom, and how many requests are left |
| `POST /mentor/portfolio`    | Draft a summary and résumé lines about the signed-in account only  |
| `POST /mentor/pull`         | Summarize a pull request and name what to check                    |
| `POST /mentor/issue`        | Explain an issue from the sources in the request                   |

### AI

Off unless the service has a provider and its key. Features use the `Provider` interface in `ai.py`, so another vendor needs one more class there.

- **Grounded.** The answer follows a schema, and `mentor.py` removes what the sources do not support before it is returned.
- **Optional.** The Plan page is useful without it, and guests lose nothing else.
- **Limited.** One request at a time per account, daily limits per account and in total, a daily and a monthly limit for the cost, reserved before each request, and answers are reused for the rest of the browser session. A failed request counts too, because it may have cost something.
- **Cancellable.** The service answers with blanks until the result is there, because browsers stop an extension's worker after 30 silent seconds. When the page closes, the connection ends and so does the provider's request.
- **Measured.** `backend/evals/mentor.py` runs a fixed set of issues, changes and a contribution history, including injection attempts, against the configured provider.

The adapter asks one model once. When it declines, that is the answer: no other model is asked. [AI providers](AI_PROVIDERS.md) has the comparison and every limit.

### Why a GitHub App

Both kinds of GitHub application use the same authorization code flow with PKCE. GitHub [recommends GitHub Apps](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/differences-between-github-apps-and-oauth-apps): their user tokens expire after 8 hours, and they have fine-grained permissions instead of broad scopes. Ours requests no permissions, so its tokens can read public data only.

A session lasts no longer than its GitHub token. The service discards refresh tokens, so there is no long-lived credential to steal. The cost is that people reconnect after 8 hours or a browser restart.

### Sign-in steps

1. The extension creates a random state and a proof key, then opens the service in the browser's sign-in window (`identity.launchWebAuthFlow`).
2. The service creates its own state and proof key for GitHub, ties them to that browser with a cookie, and redirects to GitHub.
3. GitHub redirects back. The service checks and deletes the state, exchanges the code, and encrypts the token.
4. The service redirects to the extension with a one-time code that lasts 60 seconds.
5. The extension checks its state and sends the code with its proof key. It receives a session token.

The [security document](SECURITY_AND_PRIVACY.md#sign-in-threats) lists what each step prevents.

## Decisions

| Choice                  | Reason                                                                                                          |
| ----------------------- | --------------------------------------------------------------------------------------------------------------- |
| WXT                     | Generates the Manifest V3 manifest and bundles each entrypoint on top of Vite.                                  |
| Explicit imports        | WXT auto-imports are off, so each file shows what it depends on.                                                |
| TypeScript 6.0          | `typescript-eslint` does not support TypeScript 7 yet.                                                          |
| Tailwind CSS 4          | Design tokens live in one CSS file, with no runtime styling cost.                                               |
| Bundled font            | Manifest V3 pages should work offline and make no third-party requests.                                         |
| Playwright's Chromium   | Branded Chrome and Edge no longer accept the flags that load an unpacked extension.                             |
| npm                     | It ships with Node.js, so contributors install nothing extra.                                                   |
| No content script       | Tab events already report GitHub navigation, so page code would add risk without benefit.                       |
| Valibot                 | Validates messages, stored values and API data. Its unused parts are removed from the bundle.                   |
| Fixed extension ID      | A public key in the manifest keeps the ID stable, which the sign-in service checks.                             |
| Guests skip the service | GitHub's API allows direct browser requests, so guest data never passes through our server.                     |
| No library on a server  | Saved items need no account and no database table. The cost is no sync between devices.                         |
| Anthropic's Python SDK  | Apache-2.0 licensed and maintained by the provider. Handles retries, timeouts and errors. Not in the extension. |
| Lucide icons            | One consistent open-licensed set. Only the icons in use are bundled.                                            |
| Chromium browsers only  | One target is tested today. WXT can also build for Firefox when we are ready to test it.                        |

Security rules for AI are in [Security and privacy](SECURITY_AND_PRIVACY.md#ai-and-untrusted-content).
