# Development standards

## Code

- TypeScript is strict. Do not use `any`, and explain any suppressed lint rule in a comment.
- Validate data where it enters the extension: API responses, messages and stored values.
- Keep logic in `src/lib`, shared interface code in `src/ui`, and page shells in `src/entrypoints`.
- Python is typed with strict mypy. Change the database only through an Alembic migration.
- Put code used by one entrypoint beside it. Share it when a second caller appears.
- Write comments for reasons the code cannot show.

## Dependencies

Before adding one, check whether the platform or an installed package already does the job. The commit message must state the need, license, maintenance status and bundle cost. The lockfile is committed and CI installs with `npm ci`.

## Tests

| Layer      | Tool       | Covers                                                                |
| ---------- | ---------- | --------------------------------------------------------------------- |
| Unit       | Vitest     | Logic in `src/lib`                                                    |
| Service    | pytest     | The sign-in service against a real PostgreSQL, including migrations   |
| End to end | Playwright | The extension in Chromium with the real service and a stand-in GitHub |

Tests must not call live third-party services. A bug fix includes a test that fails without the fix.

## Git and CI

- The owner develops directly on `main`, without feature branches or pull requests. Everyone else, including Dependabot, uses a pull request that must pass CI.
- Run every local check before pushing, because a direct push reaches `main` before CI runs.
- If CI fails on `main`, fix it with a new commit before other work. A phase is complete only when every CI job passes on its final commit.
- Nobody can force push or delete `main`, including the owner.
- Use Conventional Commits: `feat`, `fix`, `docs`, `test`, `refactor`, `build`, `ci`, `chore`.
- `main` must always build. CI checks formatting, linting, types, tests, dependencies and the production build.
- GitHub Actions are pinned to commit hashes, and workflows get read-only tokens.

## Done means

The feature works end to end, failure cases are handled, the interface has been inspected in a browser, documentation matches the behavior, and CI passes on the final commit.
