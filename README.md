# OpenSource Lens

An intelligent open-source companion for discovering, understanding and contributing to GitHub projects.

[![CI](https://github.com/YushBytes/OpenSource-Lens/actions/workflows/ci.yml/badge.svg)](https://github.com/YushBytes/OpenSource-Lens/actions/workflows/ci.yml)

> **Status: Phase 0, engineering foundation.** The extension builds and loads, and its popup shows the installed version and the browser access it requests. It has no GitHub features yet and is not on any extension store.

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

`npm run dev` starts a development build that reloads as you edit.

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Design system](docs/DESIGN_SYSTEM.md)
- [Development standards](docs/DEVELOPMENT_STANDARDS.md)
- [Security and privacy](docs/SECURITY_AND_PRIVACY.md)

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md) to get started. Report vulnerabilities privately, as described in [SECURITY.md](SECURITY.md).

## License

Copyright 2026 Ayush Rahul Bidwai. Licensed under [Apache-2.0](LICENSE).

OpenSource Lens is an independent project and is not affiliated with GitHub.
