# Security and privacy

## Current state

| Area                                | Today |
| ----------------------------------- | ----- |
| Browser permissions and site access | None  |
| Network requests                    | None  |
| Stored data                         | None  |
| Accounts, analytics and telemetry   | None  |

An end-to-end test fails if the built manifest gains any access. Changing it requires updating that test and the table below.

| Permission | Why it is needed | Added in |
| ---------- | ---------------- | -------- |
| None       |                  |          |

The rest of this page sets rules for features that are not built yet.

## Permissions

- Request the narrowest permission, and prefer optional permissions asked for at the moment of use.
- Do not request `<all_urls>`, `history`, `cookies` or `webRequest`.
- Do not load remote code or weaken the default extension content security policy.

## Data

- Collect only what a visible feature needs. Never collect browsing history.
- Keep data on the device by default. Sending it elsewhere needs clear consent that names the destination.
- Give every stored item a purpose, an expiry or a size limit, and a way for the user to delete it.
- Remove tokens and cached private data when the user signs out.

## GitHub API

Limits below come from GitHub's documentation, checked in December 2026.

| Request                        | Limit          |
| ------------------------------ | -------------- |
| REST, unauthenticated          | 60 per hour    |
| REST, signed-in user           | 5,000 per hour |
| Search, unauthenticated        | 10 per minute  |
| Search, signed-in user         | 30 per minute  |
| Code search (requires sign-in) | 10 per minute  |

- Read the rate-limit headers, honor `retry-after`, and tell the user when a limit is reached. Secondary limits also apply.
- Cache responses with their `ETag` and send conditional requests. An authorized request that returns `304` does not use the primary limit.
- Show when cached data was last updated.
- Partition cached data by account so private data cannot appear for another user.

Sources: [rate limits](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api), [best practices](https://docs.github.com/en/rest/using-the-rest-api/best-practices-for-using-the-rest-api), [search](https://docs.github.com/en/rest/search/search).

## Authentication boundaries

- Public features should work signed out, within the lower limits.
- An extension package is public, so it must never contain a client secret or shared API key.
- Request read-only, minimal GitHub access. Never ask for a password.
- Keep tokens in extension contexts. Content scripts and web pages must never receive them.
- Prefer `storage.session`, which is held in memory. `storage.local` is not a secret store, so persisting a token there needs its own review.

The sign-in method will be chosen in Phase 1.

## AI and untrusted content

Anyone can write a README, issue, comment or code file. Any of them may contain instructions aimed at an AI model.

- Pass repository content as clearly separated data, never as instructions.
- Give the model no tokens and no ability to act. A person confirms every action that changes something.
- Validate model output against a schema, and render it as text or sanitized Markdown. Do not load images or follow links from it automatically.
- Check that cited sources exist in the supplied content.
- Tell the user what will be sent, and to which provider. Private repository content needs separate consent.
- Include injection attempts in the test cases.

These measures reduce the risk of prompt injection; they do not remove it. Limiting what the model can do is the main defense.

## Report a problem

See [SECURITY.md](../SECURITY.md).
