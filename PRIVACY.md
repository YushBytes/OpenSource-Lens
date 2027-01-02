# Privacy policy

Last changed: 2 January 2027. This policy covers the OpenSource Lens browser extension and the optional sign-in service it can connect to. The guest version has no sign-in, so nothing here about that service or about AI applies to it: it talks only to GitHub.

## In short

- No analytics, advertising, tracking or browsing history.
- Without an account, the extension talks only to GitHub.
- AI is turned off: the sign-in service has no AI provider, so nothing is sent to one. If that changes, something is sent only when you press the button for it, and only public text.
- Your preferences, saved and watched items and goals stay in your browser.
- Your data is never sold, or shared for any purpose that is not described here.

## What the extension reads

The address of the GitHub tab in front of you, to recognize the repository, issue, pull request or profile it shows. It adds nothing to the page and reads nothing from it. Addresses on other sites are not visible to the extension.

## What it sends, and where

| To                                       | When                                                                                                                                                          | What                                                                                                                                                                                                                                                               |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| GitHub (`api.github.com`)                | You open the extension on a GitHub page, search, open recommendations, research a repository, look for issues, look up contributions, or check what you watch | The public name, number, username, search words and filters that the request is about. Recommendations send the languages and topics you chose.                                                                                                                    |
| GitHub (`avatars.githubusercontent.com`) | A profile picture is shown                                                                                                                                    | The request for the picture                                                                                                                                                                                                                                        |
| The sign-in service                      | Only if you connect a GitHub account                                                                                                                          | The same requests, which the service passes to GitHub with your authorization                                                                                                                                                                                      |
| An AI provider, through the service      | Never at present. If the service has a provider: you press "Send" on a Plan, Review or Portfolio page. The page names the provider first                      | The public text shown on that page: the issue or pull request, comments, and parts of the project's files or of the change. For a portfolio, it is your GitHub username and a list of your public contributions. Not your name, account, preferences or IP address |

GitHub receives your IP address, as any website does, and handles it under [its own privacy statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement).

## Background checks

There are none unless you turn them on. If you watch something and choose "About every 3 hours" or "About once a day", the extension asks GitHub about those items at that pace while your browser is open. Notifications need a separate permission that your browser asks you about. "Turn off watching and delete its data" in the Inbox ends all of it.

## What is stored

| Data                                                                             | Where                   | Until                                                                              |
| -------------------------------------------------------------------------------- | ----------------------- | ---------------------------------------------------------------------------------- |
| Theme, preferences, saved repositories, saved and hidden issues, goals           | Your browser, on disk   | You delete them, or remove the extension                                           |
| Repositories, issues and pull requests that you watch, and changes found in them | Your browser, on disk   | Checks end after 90 days and changes are deleted after 30, or when you delete them |
| Copies of public GitHub answers                                                  | Your browser, in memory | 24 hours, or the browser closes                                                    |
| Your session and GitHub username                                                 | Your browser, in memory | You disconnect, 8 hours pass, or the browser closes                                |
| AI answers that you choose to keep, with their sources                           | Your browser, on disk   | 30 days, or you delete them                                                        |
| How many AI requests you made today, with your GitHub ID                         | The sign-in service     | The end of the day (UTC)                                                           |
| Your GitHub username and ID, and an encrypted GitHub token                       | The sign-in service     | You disconnect, or 8 hours pass                                                    |

If AI is turned on, the service passes requests on without storing them. The provider can keep what it receives for a limited time under its own terms; for Anthropic, see its [privacy center](https://privacy.claude.com).

The service's log holds the time, the kind of request, its result and its duration. It holds no addresses, usernames, search words, pages or tokens. IP addresses are used in memory for one minute at most, to limit misuse.

## Your choices

- Use everything as a guest, without connecting an account.
- Disconnect in Settings. This deletes the service's copy and revokes the token at GitHub.
- Select "Delete all local data" in Settings to remove everything from your browser.
- Remove access at any time under [Authorized GitHub Apps](https://github.com/settings/apps/authorizations).

## Limited use

The use of information received by OpenSource Lens complies with the [Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq), including the Limited Use requirements. Data is used only for the features described above. It is not used for advertising or credit decisions, and no person reads it.

## Changes and questions

Changes are published here, with their history in the public repository. Ask questions by opening a [GitHub issue](https://github.com/YushBytes/OpenSource-Lens/issues). For anything sensitive, use the [private report form](https://github.com/YushBytes/OpenSource-Lens/security/advisories/new).
