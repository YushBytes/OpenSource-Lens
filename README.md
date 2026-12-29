# OpenSource Lens

Find an open-source issue to work on, see who may already be on it, and get a first local step with its sources.

[![CI](https://github.com/YushBytes/OpenSource-Lens/actions/workflows/ci.yml/badge.svg)](https://github.com/YushBytes/OpenSource-Lens/actions/workflows/ci.yml)

> **Status: in development.** You can build and load the extension today. It is not on any extension store, and there is no hosted sign-in service, so connecting a GitHub account needs the [local service](docs/LOCAL_SETUP.md).

<img src="docs/images/discover.png" alt="Discover page with recommended repositories, each listing the reasons it matches" width="820" />

<p>
  <img src="docs/images/popup.png" alt="Popup summarizing the bat repository" width="270" />
  <img src="docs/images/side-panel.png" alt="Side panel with contribution actions and activity for the bat repository" width="270" />
  <img src="docs/images/side-panel-dark.png" alt="Side panel recommendations in dark mode" width="270" />
</p>

More: [issues](docs/release/images/1-issues.png), [issue](docs/release/images/2-issue.png), [plan](docs/release/images/3-plan.png), [review](docs/release/images/5-review.png), [research](docs/images/research.png), [activity](docs/images/activity.png), [search](docs/images/search.png), [saved](docs/images/saved.png), [preferences](docs/images/preferences.png), [settings](docs/images/settings.png), [welcome](docs/images/welcome.png), [dark theme](docs/images/discover-dark.png).

## What it does

- Recommends repositories that fit your languages, interests and experience, and gives the reasons. The [method](docs/RECOMMENDATIONS.md) is public, uses no AI and does not rank by stars.
- Searches GitHub by keyword, language, topic, license, stars, activity, good first issues and help wanted issues.
- Saves repositories on your device, in step across the popup, side panel and workspace.
- Describes the public repository, issue, pull request or profile open in your GitHub tab.
- Shows what a project expects from contributors: license, contributing guide, code of conduct and templates.
- Finds open issues in the projects you saved or were recommended, says why each one matches, and shows whether someone is already on it.
- Shows anyone's public contributions over a chosen period, with sources, personal goals and an export.
- Researches a repository in depth: its purpose in its own words, what its guide asks for, commits, releases and how pull requests end, each with a link to the source.
- Collects what you need to start on an issue: sources, commands and a plan to edit. If the service has an AI provider, it can also explain the issue and cite the lines it used.
- Shows what a pull request touches, how it was checked and reviewed, its changes line by line, and questions to think about. It never judges a change or posts a review.
- Turns public contributions into a portfolio text with a link to every source, says what is missing, and suggests next steps by fixed rules. It gives no score.
- Watches the repositories, issues and pull requests you choose, and lists what changed in an inbox. Automatic checks and notifications are off until you turn them on.
- Follows you as you browse GitHub, without adding anything to its pages.
- Works as a guest. Connecting GitHub raises the limit from 60 to 5,000 requests per hour and still reads public data only.
- Keeps no browsing history and sends no analytics.

## Why

Finding a project worth contributing to is slow. You have to judge whether it is active, how it is organised, and which issue suits your skills. OpenSource Lens aims to answer those questions where you already are: on GitHub. See the [product vision](docs/PRODUCT_VISION.md) and [roadmap](docs/ROADMAP.md).

## Run it locally

You need Node.js 24 or later.

```sh
git clone https://github.com/YushBytes/OpenSource-Lens.git
cd OpenSource-Lens
npm ci
npm run build
```

Then load it in Chrome or another Chromium browser:

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Select **Load unpacked** and choose `.output/chrome-mv3`.

`npm run dev` starts a development build that reloads as you edit. Load `.output/chrome-mv3-dev` the same way.

To connect a GitHub account, follow the [local setup guide](docs/LOCAL_SETUP.md).

## Releases

Nothing is published yet. `npm run package` makes a checked, reproducible ZIP. See the [release guide](docs/release/RELEASE.md), [deployment guide](docs/release/DEPLOYMENT.md), [changelog](CHANGELOG.md) and [privacy policy](PRIVACY.md).

## Documentation

- [User guide](docs/USER_GUIDE.md), with help when something does not work
- [Local setup](docs/LOCAL_SETUP.md)
- [Architecture](docs/ARCHITECTURE.md)
- [How recommendations work](docs/RECOMMENDATIONS.md)
- [Design system](docs/DESIGN_SYSTEM.md)
- [Development standards](docs/DEVELOPMENT_STANDARDS.md)
- [Security and privacy](docs/SECURITY_AND_PRIVACY.md)

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md) to get started. Report vulnerabilities privately, as described in [SECURITY.md](SECURITY.md).

## License

Copyright 2026 Ayush Rahul Bidwai. Licensed under [Apache-2.0](LICENSE).

OpenSource Lens is an independent project and is not affiliated with GitHub.
