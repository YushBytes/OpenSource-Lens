# Security and privacy

## Current state

| Permission                 | Why it is needed                                                                                                               | Added in |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | -------- |
| `identity`                 | Opens GitHub's sign-in window when the user chooses to connect                                                                 | Phase 1  |
| `storage`                  | Keeps the theme, preferences, saved items, kept answers, session and cached responses                                          | Phase 1  |
| `sidePanel`                | Shows details beside the page                                                                                                  | Phase 1  |
| `alarms`                   | Wakes the extension to check watched items, only if someone chooses how often. It shows no warning at installation             | Phase 10 |
| `notifications` (optional) | Shows a browser notification about watched items. Requested when someone turns it on, and given back when they delete watching | Phase 10 |
| `https://github.com/*`     | Reads the address of GitHub tabs to recognize the page. No code runs in them                                                   | Phase 1  |

Chrome describes the last one as "Read and change your data on github.com", because it has no narrower wording. Tests fail if the built manifest or the package gains any other access.

| Destination                          | When                                                                                                             | What is sent                                                                                                 |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `api.github.com`                     | Guest opens the extension on a GitHub page                                                                       | The public page's owner, name and number                                                                     |
| `api.github.com`                     | Guest opens the Research page                                                                                    | The repository's owner and name                                                                              |
| `api.github.com`                     | Guest searches or opens recommendations                                                                          | Search words, filters and the languages and topics chosen as preferences                                     |
| `api.github.com`                     | Guest looks for issues or opens one                                                                              | Search words, filters, the names of saved or recommended repositories searched, and the issue's address      |
| `api.github.com`                     | Guest reviews a pull request                                                                                     | The repository's owner and name, the pull request's number and its newest commit                             |
| `api.github.com`                     | Guest looks up someone's contributions                                                                           | The username, a date range and the names of repositories found                                               |
| `api.github.com`                     | Guest watches something, checks by hand or chose automatic checks                                                | The names and numbers of watched items                                                                       |
| `avatars.githubusercontent.com`      | An avatar is shown                                                                                               | The image request                                                                                            |
| The sign-in service                  | Only after choosing to connect                                                                                   | The same requests, with a session token                                                                      |
| The AI provider, through the service | Someone presses "Send" on a Plan, Review or Portfolio page, which names the provider, the model and every source | The public sources shown on the page. No token, address or preference, and the username only for a portfolio |

| Stored data                                                                    | Where              | Kept until                                                               |
| ------------------------------------------------------------------------------ | ------------------ | ------------------------------------------------------------------------ |
| Theme                                                                          | Browser, on disk   | Deleted in settings or the extension is removed                          |
| Up to 20 goals, with the username they are about                               | Browser, on disk   | Deleted by the user or the extension is removed                          |
| Up to 500 saved and 500 hidden issues                                          | Browser, on disk   | Deleted by the user or the extension is removed                          |
| Preferences and up to 500 saved repositories                                   | Browser, on disk   | Deleted by the user or the extension is removed                          |
| Up to 10 AI answers with their sources                                         | Browser, on disk   | Kept only on request, for 30 days or until deleted                       |
| Up to 50 watched items, 200 changes found in them, and the settings for checks | Browser, on disk   | Items are checked for 90 days, changes are kept for 30, or until deleted |
| Session token, GitHub login and ID                                             | Browser, in memory | Disconnect, expiry (8 hours at most) or browser restart                  |
| Cached public responses                                                        | Browser, in memory | 24 hours, 150 entries, account change or browser restart                 |
| Rate limit status                                                              | Browser, in memory | Account change or browser restart                                        |
| Encrypted GitHub token, GitHub login and ID                                    | Service database   | Disconnect or expiry (8 hours at most)                                   |
| AI requests per account and day                                                | Service database   | Removed after the day ends (UTC)                                         |
| What AI requests cost per day, for everyone together, with no accounts         | Service database   | 62 days                                                                  |
| Sign-in in progress                                                            | Service database   | Used once, or 10 minutes                                                 |

There is no telemetry. Service logs record the time, the endpoint's template, the status and the duration. They never include the page viewed, query strings, addresses, tokens or codes.

Cached responses exist only to show pages, but while they last they reveal which pages were opened. Settings has controls to clear them and to delete everything.

Preferences and saved repositories stay on the device and are not synchronized. Each GitHub account has its own collection, stored under its GitHub ID, and so does the guest. They stay after disconnecting so that they are there next time; "Delete all local data" removes them for every account. Someone else who uses the same browser profile could read them.

Nothing about the GitHub account is used for recommendations by default. "Read my public repositories" in Preferences reads the languages and topics of the person's public repositories once, after they press it, and only fills in the form. It is kept only if they save.

Watching is off until someone selects Watch, and nothing runs in the background until they choose how often. Automatic checks run at most every three hours, only for the current account and only while the browser is open. They stop when nothing is left to watch, and pause after a failure or near GitHub's request limit. Notifications are made by the browser on the device. There is no push service.

## Sign-in threats

| Threat                                                          | Protection                                                                                      |
| --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Client secret extracted from the extension                      | The secret exists only in the service                                                           |
| GitHub's code intercepted                                       | PKCE: the code is useless without the service's proof key                                       |
| Our one-time code intercepted                                   | A second proof key held by the extension. A wrong guess destroys the code and revokes the token |
| Replayed callback or code                                       | Each is deleted as it is read, so only the first use can succeed                                |
| Forged callback, or a victim signed in to an attacker's account | State is checked by both the service and the extension, and tied to the browser by a cookie     |
| Redirect to another site or extension                           | The redirect address must match an allowed extension ID exactly                                 |
| Database theft                                                  | GitHub tokens are encrypted with a key kept outside the database. Session tokens are hashed     |
| A web page reading the session                                  | The session is in extension-only memory, no code runs in pages, and other senders are refused   |
| Misuse of the user's token through the service                  | Read-only requests to an allowlist of public endpoints                                          |
| Hostile text in a README or guide                               | Shown as plain text only, with links built from GitHub's own file address and bounded parsing   |
| Mixed accounts                                                  | Cache keys include the account, and changing account cancels requests and clears the cache      |

Users can disconnect in settings, which revokes the token at GitHub. If GitHub cannot be reached, the extension says so and links to [Authorized GitHub Apps](https://github.com/settings/apps/authorizations), where access can always be removed.

Rate limits count each IPv4 address, and each IPv6 /64 network, as one client.

Known limits: rate limits are counted per process, and a program with full access to the user's computer can read browser memory.

The rest of this page sets rules for new features.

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

## AI and untrusted content

Anyone can write a README, issue, comment or code file. Any of them may contain instructions aimed at an AI model.

- Pass repository content as clearly separated data, never as instructions.
- Give the model no tokens and no ability to act. A person confirms every action that changes something.
- Validate model output against a schema, and render it as text or sanitized Markdown. Do not load images or follow links from it automatically.
- Check that cited sources exist in the supplied content.
- Tell the user what will be sent, and to which provider. Private repository content needs separate consent.
- Include injection attempts in the test cases.

How the Plan and Review pages follow these rules:

| Threat                                        | Protection                                                                                                                                                                                                                               |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Instructions inside an issue, comment or file | Each source is wrapped in a mark that is random per request, the model has no tools, and its answer is only shown                                                                                                                        |
| Invented sources, files, commands or links    | The service removes citations outside the sources, commands and files that the cited lines do not contain, and unknown links. The page says how many. Statements without a citation are labeled                                          |
| A remark about a change that nobody can check | Concerns without a valid line are removed, and the rest are titled "Worth checking, not confirmed"                                                                                                                                       |
| Invented achievements in a portfolio          | Lines without a valid source, and lines or sentences with a number or a role that their source does not contain, are removed. Numbers written as words are not caught, so the page asks the person to read the text before sharing it    |
| AI drafts about someone else                  | The service refuses any account but the signed-in one                                                                                                                                                                                    |
| Harmful text in the answer                    | Invisible characters are removed, and everything is shown as plain text                                                                                                                                                                  |
| Data sent without consent                     | Every request starts with a button beside the provider's name and the sources. If the sources change after they were shown, nothing is sent                                                                                              |
| Using the service as a free AI                | Only a session can ask, the instructions are fixed, sources are limited to 12, 60,000 characters and 90,000 bytes, and requests are counted per account and in total before the provider is called                                       |
| Unexpected cost                               | The most that a request can cost is reserved in the database before it is sent, against a daily and a monthly limit for everyone together. Nothing is repeated automatically. Bodies over 256,000 bytes are refused before they are read |
| Avoiding a refusal                            | When the model declines, no other model is asked                                                                                                                                                                                         |
| The provider's key                            | It exists only in the service, and errors never repeat what the provider said                                                                                                                                                            |

A cited line shows where a statement comes from. It does not prove that the statement is right, and the page says so.

These measures reduce the risk of prompt injection; they do not remove it. Limiting what the model can do is the main defense.

## Report a problem

See [SECURITY.md](../SECURITY.md).
