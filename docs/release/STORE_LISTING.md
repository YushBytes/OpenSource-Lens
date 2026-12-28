# Chrome Web Store listing (draft)

**Status: NOT PUBLISHED.** Copy these texts into the dashboard. Every claim describes a feature that exists.

## Store listing

- **Name:** OpenSource Lens
- **Category:** Developer Tools
- **Language:** English
- **Summary:** An intelligent open-source companion for discovering, understanding and contributing to GitHub projects.
- **Homepage:** `https://github.com/YushBytes/OpenSource-Lens`
- **Support:** `https://github.com/YushBytes/OpenSource-Lens/issues`

**Description**

> OpenSource Lens helps you find an open-source project worth your time, understand it, and make a useful contribution.
>
> FIND: Choose your languages and interests. Get repositories and open issues that fit, each with the reasons. The method is public and does not rank by stars.
>
> UNDERSTAND: See what a repository is for, how active it is and what it asks of contributors, with a link to the source of every statement.
>
> CHECK BEFORE YOU START: See whether an issue is still open, assigned, or already has a pull request.
>
> FOLLOW YOUR WORK: See public contributions over any period, set personal goals and export the list.
>
> KEEP AN EYE ON IT: Watch a repository, issue or pull request and see releases, comments and status changes in one inbox. Automatic checks and notifications are off until you turn them on.
>
> Works without an account. Connecting GitHub is optional, raises GitHub's request limit, and still reads public data only.
>
> No analytics, no ads, no browsing history. Your saved items stay in your browser. The code is open source under Apache-2.0.
>
> OpenSource Lens is an independent project and is not affiliated with GitHub.

**Images** in `docs/release/images`, all with live public data: `1-discover.png`, `2-issues.png`, `3-research.png`, `4-activity.png`, `5-review.png` (1280×800) and `promo-440x280.png`. The store icon is `public/icon/128.png`.

## Privacy practices

- **Single purpose:** Helps developers find, understand and contribute to public GitHub projects.
- **Remote code:** No. All code is in the package.
- **Privacy policy:** `https://github.com/YushBytes/OpenSource-Lens/blob/main/PRIVACY.md`

| Permission                 | Justification                                                                                                                                                        |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `identity`                 | Opens GitHub's sign-in window, only when the user chooses to connect an account.                                                                                     |
| `storage`                  | Keeps the user's theme, preferences, saved repositories and issues, goals, watched items, kept AI answers and session, and short-lived copies of public GitHub data. |
| `sidePanel`                | Shows details about the current GitHub page beside it.                                                                                                               |
| `alarms`                   | Checks the repositories, issues and pull requests that the user chose to watch, only if the user chose automatic checks.                                             |
| `notifications` (optional) | Tells the user about changes in what they watch. Requested only when they turn this on.                                                                              |
| `https://github.com/*`     | Reads the address of the GitHub tab in front to recognize the repository, issue, pull request or profile. No script runs in the page and its content is not read.    |

**Data collection.** The owner must decide and certify these answers. The facts:

- _Personally identifiable information / authentication information:_ if a user connects, the service stores a GitHub username, ID and encrypted token for up to 8 hours.
- _Web history:_ no. Only the address of the GitHub tab in front is read, to show that page. It is kept in memory for up to 24 hours as the key of a cached answer.
- _Website content:_ only if the service has an AI provider and a user presses "Send", public text from GitHub goes to that provider through the service. The service does not store it.
- _Everything else:_ not collected.

## Steps for reviewers

1. Open `https://github.com/withastro/astro` and select the toolbar button. The popup describes the repository.
2. Select **Research** to see the sources.
3. In the workspace, open **Preferences**, choose a language and an interest, and save. **Discover** and **Issues** then show matches with reasons.
4. Open **Activity** and enter any GitHub username.
5. On any issue in **Issues**, open it and select **Plan the work** to see its sources and commands.
6. Open any pull request and select **Review this change** in the popup.
7. On the same pull request, select **Watch**, then open the bell at the top. Automatic checks are under **When to check**.
8. No account is needed. To test sign-in, open **Settings** and select **Connect GitHub** with any GitHub account.
