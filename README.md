# OpenSource Lens

An intelligent open-source companion for discovering, understanding and contributing to GitHub projects.

[![CI](https://github.com/YushBytes/OpenSource-Lens/actions/workflows/ci.yml/badge.svg)](https://github.com/YushBytes/OpenSource-Lens/actions/workflows/ci.yml)

> **Status: Phase 1, in review.** You can build and load the extension today. It is not on any extension store, and there is no hosted sign-in service, so connecting a GitHub account needs the [local service](docs/LOCAL_SETUP.md).

<p>
  <img src="docs/images/popup.png" alt="Popup summarizing the React repository" width="300" />
  <img src="docs/images/side-panel.png" alt="Side panel with activity, contribution files and languages for the React repository, in dark mode" width="300" />
</p>

## What it does

- Describes the public repository, issue, pull request or profile open in your GitHub tab.
- Shows what a project expects from contributors: license, contributing guide, code of conduct and templates.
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

## Documentation

- [Local setup](docs/LOCAL_SETUP.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Design system](docs/DESIGN_SYSTEM.md)
- [Development standards](docs/DEVELOPMENT_STANDARDS.md)
- [Security and privacy](docs/SECURITY_AND_PRIVACY.md)

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md) to get started. Report vulnerabilities privately, as described in [SECURITY.md](SECURITY.md).

## License

Copyright 2026 Ayush Rahul Bidwai. Licensed under [Apache-2.0](LICENSE).

OpenSource Lens is an independent project and is not affiliated with GitHub.
