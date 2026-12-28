# Contributing

Thanks for helping. By taking part you agree to the [Code of Conduct](CODE_OF_CONDUCT.md).

## Before you start

- For a bug or a small fix, open a pull request directly.
- For a feature, a new dependency or a new browser permission, open an issue first. The [roadmap](docs/ROADMAP.md) shows what is in scope now.

## Set up

You need Node.js 24 or later.

```sh
npm ci
npx playwright install chromium
npm run dev
```

The [local setup guide](docs/LOCAL_SETUP.md) covers the sign-in service. The end-to-end tests start it for you, but they need [uv](https://docs.astral.sh/uv/) and the database: `docker compose up -d db`.

## Check your change

CI runs these same commands. Build before the end-to-end tests, because they load the built extension.

```sh
npm run format:check
npm run lint
npm run typecheck
npm test
npm run build
npm run build:e2e
npm run test:e2e
```

For changes in `backend/`, run these there:

```sh
uv run ruff format --check .
uv run ruff check .
uv run mypy
uv run pytest
```

## Open a pull request

The maintainer commits directly to `main`. All other changes arrive as pull requests.

- Branch from `main` and keep each pull request to one change.
- Use [Conventional Commits](https://www.conventionalcommits.org/), for example `feat: show repository license`.
- Add a test for new behavior. Include light and dark screenshots for interface changes.
- Follow the [development standards](docs/DEVELOPMENT_STANDARDS.md) and [design system](docs/DESIGN_SYSTEM.md).

Contributions are licensed under [Apache-2.0](LICENSE).
