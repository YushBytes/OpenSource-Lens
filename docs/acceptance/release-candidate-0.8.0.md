# Release candidate, version 0.8.0

2026-12-29. **Result: ready for the owner's steps. AI is off. Nothing is published, uploaded, deployed or bought, no account was registered, and no AI request was made.**

This record keeps three things apart: what ran on this machine, what a stand-in for GitHub answered, and what only the real production setup can show.

## Found and fixed

| Problem                                                                                                                     | Fix                                                                      |
| --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Plan and Review told guests to connect GitHub "to have an AI explain this". Production has no AI, so it was a false promise | Nothing mentions AI unless the connected service can offer it            |
| A store ZIP built for a test address had the same name as a real one                                                        | It is named `-rehearsal.zip`, and the script says not to upload it       |
| Words in the documentation could change the package's styles, and so its checksum                                           | Only the source is scanned. The styles lost only rules that no page used |
| The store's summary did not say what the extension does for people                                                          | It names the benefit, in 112 characters of 132                           |
| The listing, screenshots and reviewer steps were from before 0.8.0                                                          | Rewritten and taken again from the 0.8.0 store build                     |

No defect was found in the service, its container setup or its deployment guide.

## Production setup, rehearsed on this machine

The files in `deploy/` ran unchanged in a separate Compose project, with throwaway secrets and an empty database, for the host `rehearsal.opensource-lens.internal`. Only the address of GitHub was replaced, by the stand-in from the browser tests. The project, its data and its images were deleted afterwards.

| Area         | What passed                                                                                                                                                                   |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| HTTPS        | HTTP answers 308 to HTTPS. The certificate, from Caddy's own authority, was verified. HSTS is set for a year                                                                  |
| Start        | Migrations ran on the empty database. `/health` reads the database                                                                                                            |
| Extension ID | The store build has no `key`, so the browser gave it another ID, as the store will. The service accepted that ID and refused another ID and a website. CORS is the same       |
| Sign-in      | The cookie is `__Host-`, `Secure`, `HttpOnly` and `SameSite=Lax`. Refused: a used state, an invented state, a state without its cookie, a used code and a wrong proof key     |
| Limits       | The 21st sign-in request and the 301st API request in a minute get 429. Forged `X-Forwarded-For` addresses do not help. A 300 kB body gets 413                                |
| Failure      | With the database stopped, `/health` gives 503, and recovers by itself. Sessions survive a restart of everything and a killed service                                         |
| Backup       | The guide's commands saved the database, brought back a deleted table and kept the session valid. The dump has no readable token. One migration down and up again also worked |
| AI           | No provider or key is in the container. `/mentor` says that AI is unavailable, and both tested requests got 503 `ai_off`                                                      |
| Logs         | No username, state, code, token or secret                                                                                                                                     |

## The store build in a browser

- **Connected, with the stand-in:** the rehearsal package signed in through HTTPS, then Issues, Plan, Review and Portfolio worked. Every GitHub request went through the service. No GitHub token was in the extension, and no page mentioned AI.
- **Guest, with live public data and the service stopped:** Preferences, Discover, Issues with **Check activity**, Plan, Saved and Review worked. Connecting said "The sign-in service could not be reached".
- **Toolbar popup and docked side panel, with a live GitHub issue:** both opened in a real window and described the issue of the tab in front. **Open full details** docked the panel beside the page.

No page reported a console error.

## Package

`npm run package` checked the manifest, permissions, content policy, bundled code, secrets, size and license notices. The rehearsal package's manifest has version 0.8.0, Chrome 159 as the minimum, `identity`, `storage`, `sidePanel`, `alarms`, the optional `notifications`, `https://github.com/*`, no `key`, and connects only to its service and `api.github.com`.

| File                                  | Use                                                                       |
| ------------------------------------- | ------------------------------------------------------------------------- |
| `opensource-lens-0.8.0-local.zip`     | To load by hand. Talks to a service on `localhost`                        |
| `opensource-lens-0.8.0-rehearsal.zip` | Tested the store build path. **Never upload it**: its address is not real |
| `opensource-lens-0.8.0-store.zip`     | Does not exist yet. It needs the owner's host name                        |

Built from commit `2de1fae03ad03833207c7a99e7d9ef3d8635f8f0` with Node.js 24.18.1 on Windows. The commit that adds these lines changes only documentation and builds the same files.

| File      | SHA-256                                                            |
| --------- | ------------------------------------------------------------------ |
| local     | `d47da98ea0d296c605b3fff4e9bc010b86d68aa4473e5737a9ae7a56654eb22a` |
| rehearsal | `99247049630e6f9e6c94ed12291d70cf1531a903d060ad954e6697f65ecfca4b` |

## Local checks

287 unit, 70 browser and 132 service tests, format, lint, types, both dependency audits and the package check passed. The 70 browser tests passed on Chromium 159.0.8154.6, the oldest supported version, as well as on the current one.

## Only the real setup can show

- A public certificate and DNS for the real host name.
- Sign-in with the production GitHub App, from the ID that the store assigns.
- An installation and an update from the store, and Google's review.
- Memory and speed on the chosen server.
- Edge, Brave and other Chromium browsers, macOS, and use over several days.

## Open steps for the owner

1. Choose an HTTPS host name to keep. The package contains it.
2. Register as a Chrome Web Store developer, which has a one-time fee and needs two-step verification.
3. Build the store package for that host, upload it as a draft, and copy the extension ID.
4. Create the production GitHub App and [deploy the service](../release/DEPLOYMENT.md) with that ID, with AI off.
5. Approve the [listing, images and data answers](../release/STORE_LISTING.md) and the [privacy policy](../../PRIVACY.md).
6. Submit as private, install it from the store, and run the [smoke test](../release/RELEASE.md#smoke-test). Then decide about a public release.
