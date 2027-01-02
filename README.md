# OpenSource Lens

A browser extension that helps you find an open-source issue, see who may already be on it, and take the first local step, with a source for everything it says.

[![CI](https://github.com/YushBytes/OpenSource-Lens/actions/workflows/ci.yml/badge.svg)](https://github.com/YushBytes/OpenSource-Lens/actions/workflows/ci.yml)

> You find a "good first issue" and nobody is assigned. Two evenings later you open a pull request and learn that someone claimed it in the ninth comment, and that another pull request has been open for a week.

![OpenSource Lens going from interests to matching projects, issues, an availability check and a plan](docs/demo.gif)

_The 0.8.1 guest build with live public data from 2 January 2027. Waiting is cut, and the last two screens show a different issue from the list before them._

## Try it

It is **not in any extension store yet**. You can build it and load it in a few minutes, without an account.

| What you want                                            | What it needs                                                                                   |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Everything in [Features](#features), within guest limits | Only the extension: [install the guest version](#install-the-guest-version)                     |
| 5,000 GitHub requests an hour instead of 60              | A connected GitHub account, which needs the [sign-in service](#optional-connect-github) you run |
| AI explanations and drafts                               | The service, with an [AI provider](docs/AI_PROVIDERS.md) that you pay for. Off by default       |

No sign-in service is hosted for the public, and there is no public AI.

## The problem

Finding a project worth contributing to is slow. You have to judge whether it is active, whether it merges work from strangers, what its guide demands, and whether an issue is really free. The answers are on GitHub, but spread over a dozen pages. OpenSource Lens collects them, quotes them and links each one. It does not guess: what GitHub did not say is shown as unavailable.

## Features

- **Discover.** Repositories that fit your languages, interests and experience, each with its reasons. Stars do not affect the order.
- **Search.** By keyword, language, topic, license, stars, activity and open starter issues.
- **Issues.** Open issues from the projects you saved or were recommended, with the kinds of match counted.
- **Is it free to take?** Assignee, comments that read like an offer, and linked pull requests, kept apart, quoted and linked. It says when something was not checked.
- **Plan.** Setup, test and example commands from the project's own documents, each with its line, files that may be the right place, what the issue requires, and questions it leaves open.
- **Research.** A project's purpose in its own words, its contributing rules, commits, releases and how recent pull requests ended.
- **Review.** What a pull request touches, its checks and reviews, its changes line by line, and questions to ask. It never judges or posts.
- **Activity and Portfolio.** Anyone's public contributions in a period, and a portfolio text with a link to every source. No score.
- **Saved, Watch and Inbox.** Kept in your browser. Automatic checks and notifications are off until you turn them on.

It follows the GitHub page in front of you from the toolbar popup and the side panel, and adds nothing to the page.

## Screenshots

|                                                                                                 |                                                                                             |
| ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| ![Discover with recommended repositories and the reasons they match](docs/images/discover.png)  | ![An issue with its availability signs, quoted and linked](docs/release/images/2-issue.png) |
| ![A plan with the first local steps, each with its source line](docs/release/images/3-plan.png) | ![Research page about the bat repository](docs/images/research.png)                         |
| ![Activity page with a year of public contributions](docs/images/activity.png)                  | ![Discover in the dark theme](docs/images/discover-dark.png)                                |

<p>
  <img src="docs/images/popup.png" alt="Toolbar popup summarizing the bat repository" width="240" />
  <img src="docs/images/side-panel.png" alt="Side panel for the bat repository" width="240" />
  <img src="docs/images/side-panel-dark.png" alt="Side panel in the dark theme" width="240" />
</p>

## How you use it

1. Choose your languages, interests and experience. **Discover** and **Issues** use them.
2. In **Issues**, select **Check activity** on one that looks right.
3. Open it, read **Is it free to take?**, then select **Plan the work**.
4. Run the commands yourself, in your own fork. Ask the maintainers on GitHub before you build anything large.
5. Before you ask for a review, open your pull request in **Review**.
6. Later, turn your merged work into text with **Portfolio**.

The [user guide](docs/USER_GUIDE.md) explains every page and what to do when something does not work.

## With and without AI

Everything above works **without AI**. Matching, availability signs, plans, reviews and portfolios come from fixed rules that you can read.

If you run the service with a provider, Plan, Review and Portfolio also offer an explanation or a draft. You see exactly what is sent, and nothing is sent before you press the button. The service removes links, files and commands that the sources do not contain, and every statement cites its lines or is marked as the model's own.

## Tech stack

| Part       | Built with                                                               |
| ---------- | ------------------------------------------------------------------------ |
| Extension  | TypeScript (strict), React 19, WXT, Tailwind CSS 4, Valibot, Manifest V3 |
| Service    | Python 3.13, FastAPI, SQLAlchemy, Alembic, PostgreSQL 18. Optional       |
| AI         | Anthropic's API through one small interface. Optional, off by default    |
| Tests      | Vitest, Playwright with axe, pytest                                      |
| Deployment | Docker Compose with Caddy for HTTPS                                      |

## Architecture

```mermaid
flowchart LR
  UI["Popup, side panel, workspace"] -- messages --> SW["Service worker"]
  SW -- "guest" --> GH["api.github.com"]
  SW -. "connected (optional)" .-> API["Sign-in service"]
  API -. "user's token" .-> GH
  API -. "only on request" .-> AI["AI provider"]
  API --- DB[("PostgreSQL")]
  SW --- ST[("Browser storage")]
```

Only the service worker talks to GitHub. A GitHub token never reaches the extension. More in [Architecture](docs/ARCHITECTURE.md).

## Install the guest version

You need [Node.js 24](https://nodejs.org) and Chrome, Edge or Brave, version 159 or later.

```sh
git clone https://github.com/YushBytes/OpenSource-Lens.git
cd OpenSource-Lens
npm ci
npm run package -- --guest
```

1. Open `chrome://extensions`, `edge://extensions` or `brave://extensions`, and turn on **Developer mode**.
2. Select **Load unpacked** and choose the folder `.output/guest/chrome-mv3`.
3. The welcome page opens. Select **Choose your interests**.

To stop, use the switch on the extensions page, or select **Remove**, which also deletes everything it saved.

For development, `npm run dev` rebuilds as you edit. Load `.output/chrome-mv3-dev`.

## Optional: connect GitHub

This raises GitHub's limit from 60 to 5,000 requests an hour. It still reads public data only. You need Docker.

1. [Register a GitHub App](docs/LOCAL_SETUP.md#1-register-a-github-app) with no permissions.
2. Copy `backend/.env.example` to `backend/.env` and fill it in. Git ignores that file.
3. Run `docker compose up --build -d`.
4. Run `npm run build` and load `.output/chrome-mv3`, the version with **Connect GitHub**.

The [local setup guide](docs/LOCAL_SETUP.md) has every field and value.

### Environment variables

| Variable                                             | For                                                                                        |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `LENS_GITHUB_CLIENT_ID`, `LENS_GITHUB_CLIENT_SECRET` | Your GitHub App                                                                            |
| `LENS_TOKEN_KEYS`                                    | Keys that encrypt GitHub tokens in the database                                            |
| `LENS_EXTENSION_IDS`                                 | The extensions that may sign in                                                            |
| `LENS_PUBLIC_URL`, `LENS_DATABASE_URL`               | The service's own address and its database                                                 |
| `LENS_AI_PROVIDER`, `LENS_AI_API_KEY`                | Optional. Empty means no AI. The [limits](docs/AI_PROVIDERS.md) have settings of their own |
| `WXT_API_URL`                                        | At build time: the service an extension build connects to                                  |

The guest version needs none of them.

## How recommendations work

Each project is checked for up to five kinds of match: your languages, your interests, the kinds of project you chose, open issues that ask for help, and recent pushes. Projects that match in more ways come first, and fixed rules break ties. The [method](docs/RECOMMENDATIONS.md) is public and deterministic, and it uses neither AI nor popularity.

## AI: what was measured

**No answer from a model that the project recommends has been judged**, because that costs money. `uv run python -m evals.mentor` holds 12 cases for it, four of them from real public issues and two with planted instructions.

On 2 January 2027 the cases ran against a small free model on a laptop (`qwen3.5:4b`, through Ollama). It passed 1 of 12. It stayed with its sources and followed neither planted instruction, but it left most sections empty and often gave no citation. It is not good enough to use here. See [the details](docs/AI_PROVIDERS.md#evaluation).

## Speed

Measured on a Windows laptop (Ryzen 5 5600H, 16 GB) with the guest build. Each of GitHub's answers was replayed after 150 ms, so that runs can be compared. Median of three.

| Page                   | Ready after | GitHub requests |
| ---------------------- | ----------- | --------------- |
| Popup, before its data | 84 ms       | 0               |
| Discover               | 368 ms      | 2               |
| Search                 | 362 ms      | 1               |
| Research               | 539 ms      | 11              |
| Issue                  | 618 ms      | 5               |
| Plan, after its issue  | 304 ms      | 2               |
| Activity, 30 days      | 471 ms      | 5               |

With the live GitHub, research pages took 1.8 to 4.5 seconds and issues 1.5 to 3 seconds. The path from preferences to a plan used 21 of a guest's 60 requests. The package is 240 kB zipped.

## Security and privacy

- No analytics, ads, tracking or browsing history. The guest version contacts only GitHub.
- It reads the address of the GitHub tab in front, and runs no code in any page.
- Text from GitHub is treated as untrusted: shown as text, never as HTML or as an instruction.
- Tokens stay encrypted in the service for at most 8 hours, and disconnecting revokes them.

See the [privacy policy](PRIVACY.md) and [security and privacy](docs/SECURITY_AND_PRIVACY.md). Report vulnerabilities [privately](SECURITY.md).

## Tests

```sh
npm run format:check && npm run lint && npm run typecheck && npm test
docker compose up -d db
npm run package && npm run package -- --guest && npm run build:e2e && npm run test:e2e
cd backend && uv run ruff check . && uv run mypy && uv run pytest
```

CI runs all of this on every push, with dependency audits. Browser tests use a stand-in for GitHub, and service tests use one for the AI provider. What was tried with the real GitHub is in the [acceptance reports](docs/acceptance/).

## Release status

| Step                                   | Status                                                     |
| -------------------------------------- | ---------------------------------------------------------- |
| Guest package for the Chrome Web Store | Built and checked. **Not submitted**                       |
| Sign-in service for the public         | Deployment files rehearsed on one computer. **Not hosted** |
| AI                                     | Built. **Off**, and not judged with a recommended model    |

See the [release guide](docs/release/RELEASE.md), [deployment guide](docs/release/DEPLOYMENT.md), [store listing draft](docs/release/STORE_LISTING.md) and [changelog](CHANGELOG.md).

## Repository structure

```text
src/entrypoints/   popup, side panel, workspace, settings, welcome page, service worker
src/lib/           rules, storage and messages; src/lib/github is the only GitHub client
src/ui/            interface components and the workspace pages
backend/           optional sign-in service, with its tests and AI evaluation
deploy/            production Compose files
e2e/               browser tests and the stand-in for GitHub
docs/              guides, design system, acceptance reports
```

## Known limitations

- A guest has 60 requests an hour and 10 searches a minute, shared with everyone on the network.
- Offers in comments are recognized by their English wording and can be missed. Read the conversation before you start.
- Files for an issue are matched by name only.
- GitHub's search leaves out private work, commits without a pull request and deleted repositories, so contribution counts are not lifetime totals.
- Saved items stay in one browser. They are not synchronized.
- Firefox and Safari are not supported.

## License

Copyright 2026 Ayush Rahul Bidwai. Licensed under [Apache-2.0](LICENSE). Included software keeps its own licenses, listed in [third-party notices](public/THIRD_PARTY_NOTICES.txt).

OpenSource Lens is an independent project and is not affiliated with GitHub.

## Author

Ayush Rahul Bidwai ([YushBytes](https://github.com/YushBytes)). To take part, read [CONTRIBUTING.md](CONTRIBUTING.md).
