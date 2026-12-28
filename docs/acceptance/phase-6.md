# Phase 6: Public MVP release preparation

**Result: READY, NOT PUBLISHED.** The local engineering gates pass. Registration, deployment and submission are left for the owner in the [release guide](../release/RELEASE.md).

## Delivered

- `npm run package`: a checked, reproducible ZIP with a SHA-256 checksum, in a local and a store variant. CI runs the local variant on every push. Nothing uploads or publishes.
- License notices for every bundled package, collected from the build itself and included in the extension.
- [Privacy policy](../../PRIVACY.md), [store listing draft](../release/STORE_LISTING.md) with permission reasons and reviewer steps, [changelog](../../CHANGELOG.md), store screenshots with live data, and a promotional tile.
- Production files for the sign-in service in `deploy/`, with a [guide](../release/DEPLOYMENT.md) for setup, updates, rollback, backup, secret rotation and cost.
- The service refuses to start with a public address that is not HTTPS.

## Evidence

All of this ran on 2026-12-28 on the development machine.

| Check                               | Result                                                                                                                  |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Local checks                        | 151 unit, 52 browser and 77 service tests passed, with format, lint, types and both dependency audits                   |
| Reproducible package                | The working folder and a clean clone of `1a76a33` gave the same SHA-256, `4cf8a566…7adb9bc22` (24 files, 202,319 bytes) |
| First run, update, removal          | Browser test: greeted once; data in the format of 0.1.0 kept after an update; no second greeting; removed               |
| Store variant                       | Refused without an HTTPS service. Built for a sample address: no `key`, no `localhost` in the policy or code            |
| Production stack, rehearsed locally | HTTPS with redirect and HSTS, `__Host-` secure cookie, healthy containers, migrations at start                          |
| Rate limit behind the proxy         | 24 requests with forged `X-Forwarded-For` addresses: refused after the limit was reached                                |
| Logs                                | The sign-in state did not appear in the service's log                                                                   |
| Backup and restore                  | After dropping a table, a restore brought back all three tables and the service was healthy                             |
| Permissions                         | Unchanged since Phase 1: `identity`, `storage`, `sidePanel` and `https://github.com/*`                                  |

The rehearsal used throwaway secrets, a certificate from Caddy's local authority and its own containers, which were removed.

## Not verified

- A real deployment with a public certificate and a production GitHub App. Owner only.
- Sign-in from an extension installed from the store, and the store's review. Owner only.
- The rollback and secret rotation steps in the deployment guide. They are written but were not rehearsed.
- Builds on another operating system or Node.js version giving the same checksum.

## Known limits

- One service instance only, because rate limits are counted in memory.
- Only Chromium is tested.

## Commit and hosted CI

`5212773171632538f616e99cb210ae37719e07f8`: [all three jobs passed](https://github.com/YushBytes/OpenSource-Lens/actions/runs/52255473656).
