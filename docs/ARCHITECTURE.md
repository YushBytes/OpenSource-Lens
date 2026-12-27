# Architecture

OpenSource Lens is extension-first: it runs in the browser and has no backend.

## What exists today

```text
src/
  entrypoints/popup/   Popup page. Each entrypoint is a thin shell around the UI.
  lib/                 Framework-free logic, with unit tests beside the code.
  assets/              Design tokens (theme.css) and the source of the logo.
public/icon/           Rendered extension icons.
e2e/                   Tests that load the production build in Chromium.
```

`src/lib` must not import from `src/entrypoints` or use React. That keeps logic testable without a browser.

## Decisions

| Choice                 | Reason                                                                                   |
| ---------------------- | ---------------------------------------------------------------------------------------- |
| WXT                    | Generates the Manifest V3 manifest and bundles each entrypoint on top of Vite.           |
| Explicit imports       | WXT auto-imports are off, so each file shows what it depends on.                         |
| TypeScript 6.0         | `typescript-eslint` does not support TypeScript 7 yet.                                   |
| Tailwind CSS 4         | Design tokens live in one CSS file, with no runtime styling cost.                        |
| Bundled font           | Manifest V3 pages should work offline and make no third-party requests.                  |
| Playwright's Chromium  | Branded Chrome and Edge no longer accept the flags that load an unpacked extension.      |
| npm                    | It ships with Node.js, so contributors install nothing extra.                            |
| Chromium browsers only | One target is tested today. WXT can also build for Firefox when we are ready to test it. |

## Planned, not built

These are directions, not commitments. Each is added in the phase that first needs it.

### GitHub access

One module will own every GitHub request, including authentication, caching and rate limits. No interface code will call the API directly. See [API rules](SECURITY_AND_PRIVACY.md#github-api).

### Storage

- `browser.storage` for small settings and session state.
- IndexedDB for larger cached API data, once a feature needs to query it.

### Backend

FastAPI and PostgreSQL are the intended stack. A service is justified only by something the browser cannot do safely or well, such as holding a secret or indexing data across users.

### AI

- **Provider-agnostic.** Features depend on one small interface, not on a vendor SDK.
- **Source-grounded.** Answers cite the repository content they came from. Unsupported claims are not shown.
- **Testable.** Prompts are versioned and checked against recorded cases without live calls.
- **Cost-conscious.** Deterministic logic comes first. Calls start from a user action, have size limits and are cached.
- **Optional.** Every AI feature has a useful fallback.

Security rules for AI are in [Security and privacy](SECURITY_AND_PRIVACY.md#ai-and-untrusted-content).
