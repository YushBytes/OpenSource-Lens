# Chrome Web Store listing (draft)

**Status: NOT PUBLISHED. Every text here waits for the owner's approval.** Copy the texts into the dashboard. They describe the **guest package** of version 0.8.1, the recommended first release. [Adding sign-in later](#when-sign-in-is-added) changes a few of them.

## Store listing

- **Name:** OpenSource Lens
- **Category:** Developer Tools
- **Language:** English
- **Summary** (comes from the package, cannot be edited in the dashboard): Find an open-source issue to work on, see who may already be on it, and get a first local step with its sources.
- **Homepage:** `https://github.com/YushBytes/OpenSource-Lens`
- **Support:** `https://github.com/YushBytes/OpenSource-Lens/issues`

**Description**

> Find an open-source issue you can work on, see whether someone may already be on it, and get to your first local step.
>
> FIND AN ISSUE
> Choose your languages and interests. Issues and projects are listed with the reasons they match. The method is public, and stars do not affect the order.
>
> CHECK FOR OVERLAPPING WORK
> Before you start, look for an assignee, for comments that read like an offer to do the work, and for linked pull requests. The words behind each sign are quoted and linked, so that you can judge them. When something was not checked, the page says so.
>
> TAKE THE FIRST STEP
> A plan lists the setup, test and example commands from the project's own documents, each with a link to its line. It also quotes what the issue asks for and lists what it leaves open. You run the commands yourself.
>
> KEEP GOING
> Prepare a review of a pull request, save projects and issues, see public contributions over time, and watch items for changes. Automatic checks and notifications are off until you turn them on.
>
> NO ACCOUNT NEEDED
> Everything works without signing in, within GitHub's limit of 60 requests an hour for visitors. Only public data is read. The extension never posts, comments or changes anything for you.
>
> YOUR DATA
> No analytics, no ads and no browsing history. Preferences and saved items stay in your browser, and one button deletes them. The code is open source under Apache-2.0.
>
> The signs of overlapping work are found by their wording and can miss something, so read the conversation before you start.
>
> OpenSource Lens is an independent project. It is not affiliated with or endorsed by GitHub.

**Images**, in this order, from `docs/release/images`:

| File                 | Size     | Shows                                                                       |
| -------------------- | -------- | --------------------------------------------------------------------------- |
| `1-issues.png`       | 1280×800 | Issues with the reasons they match, one of them checked for activity        |
| `2-issue.png`        | 1280×800 | An issue where someone may have offered to do the work                      |
| `3-plan.png`         | 1280×800 | The first local steps, each with its source                                 |
| `4-discover.png`     | 1280×800 | Recommended repositories                                                    |
| `5-review.png`       | 1280×800 | A pull request prepared for review                                          |
| `promo-440x280.png`  | 440×280  | Small promotional tile                                                      |
| `store-icon-128.png` | 128×128  | Store icon: 96×96 artwork with the clear border that Google's page asks for |

The screenshots were taken on 2026-12-29 as a guest, with live public data. Version 0.8.1 did not change these pages. They show public GitHub names. `2-issue.png` quotes a public comment by `YushBytes`, the owner.

## Privacy practices

- **Single purpose:** Helps developers find, understand and contribute to public GitHub projects.
- **Remote code:** No. All code is in the package.
- **Privacy policy:** `https://github.com/YushBytes/OpenSource-Lens/blob/main/PRIVACY.md`

| Permission                 | Justification                                                                                                                                                     |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `storage`                  | Keeps the user's theme, preferences, saved repositories and issues, goals and watched items, and short-lived copies of public GitHub data.                        |
| `sidePanel`                | Shows details about the current GitHub page beside it.                                                                                                            |
| `alarms`                   | Checks the repositories, issues and pull requests that the user chose to watch, only if the user chose automatic checks.                                          |
| `notifications` (optional) | Tells the user about changes in what they watch. Requested only when they turn this on.                                                                           |
| `https://github.com/*`     | Reads the address of the GitHub tab in front to recognize the repository, issue, pull request or profile. No script runs in the page and its content is not read. |

### Data use: proposed answers for the owner to certify

**Nothing here is certified.** These are the facts and a proposal for each checkbox. You make the final statement.

| Checkbox                                                 | Proposal   | Facts                                                                                                                                                                                  |
| -------------------------------------------------------- | ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Personally identifiable information                      | No         | There is no account and nothing that names the user is asked for. Goals and a looked-up GitHub username stay in the browser, apart from the request to GitHub that looks it up.        |
| Authentication information                               | No         | The guest package has no sign-in.                                                                                                                                                      |
| Location                                                 | No         | Nothing is read. GitHub sees the IP address, as any website does.                                                                                                                      |
| Web history                                              | You decide | The address of the GitHub tab in front is read to show that page. It is kept only in the browser's memory, for up to 24 hours. The page's public name goes to GitHub and nowhere else. |
| Website content                                          | You decide | Public GitHub text is requested from GitHub and shown to the user. The page itself is not read.                                                                                        |
| User activity                                            | No         | No clicks, scrolling or keystrokes are recorded or sent.                                                                                                                               |
| Health, financial information or personal communications | No         | Not handled.                                                                                                                                                                           |

The dashboard then asks you to certify that data is not sold, not used for anything unrelated to the single purpose, and not used for credit decisions. The code and [PRIVACY.md](../../PRIVACY.md) agree with that. The statement is yours.

## Steps for reviewers

Paste these under **Test instructions**. No account or password is needed.

1. Open `https://github.com/withastro/astro` and select the toolbar button. The popup describes the repository. **Open full details** opens the side panel.
2. Select **Open workspace**, then **Preferences**. Choose a language and an interest, and save. **Discover** shows projects with the reasons they match.
3. Open **Issues**. On any result, select **Check activity** to look for offers and linked pull requests.
4. Open that issue and select **Plan the work**. The first local steps and their sources appear.
5. Select **Save** on the issue. It appears under **Saved**.
6. Open any pull request on GitHub, select the toolbar button, then **Open full details** and **Review this change**.
7. Optional: on the same pull request, select **Watch**, then open the bell at the top. Automatic checks and notifications are off, and are found under **When to check**.
8. **Settings** has **Delete all local data**.

Guests share GitHub's limit of 60 requests an hour per network. If it is used up, the page says when it ends.

## When sign-in is added

With a package made by `--store`, change these before you submit the update:

- **Description:** under NO ACCOUNT NEEDED, add: "Connecting your account is optional. It raises that limit to 5,000 and still reads public data only."
- **Permission `identity`:** "Opens GitHub's sign-in window, only when the user chooses to connect an account." Add "session" to what `storage` keeps.
- **Personally identifiable information: Yes.** The service keeps a connected user's GitHub username and ID for up to 8 hours.
- **Authentication information: Yes.** It keeps an encrypted GitHub token for up to 8 hours.
- **Location: you decide.** The service uses an IP address in memory for at most a minute and does not store or log it. Your hosting company may log it.
- **Web history and website content:** for connected users, a page's public name and text also pass through the service, unlogged and not stored.
- **Reviewer step:** "Open **Settings** and select **Connect GitHub**. Any GitHub account works. **Disconnect** ends it."
- Check that the policy matches how you really run the service: no other logs, no longer backups, no AI provider, and your hosting company if the law where you live asks for it to be named.

## Before you approve

- [ ] The texts and images are what you want to say in public.
- [ ] You are content that your own comment is visible in `2-issue.png`.
- [ ] The answers under "Data use" are yours, and match [PRIVACY.md](../../PRIVACY.md).
- [ ] The support address and homepage are ones you will keep an eye on.
