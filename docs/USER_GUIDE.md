# User guide

OpenSource Lens helps you find a project, understand it, and prepare a contribution. It never posts, stars or follows anything for you.

To install it, see [Install the guest version](../README.md#install-the-guest-version). It is not in an extension store yet.

## First steps

1. Pin the toolbar button. On any GitHub repository, issue, pull request or profile, it opens a summary of that page.
2. Open the full workspace from the popup.
3. In **Preferences**, choose your languages and interests. **Discover** and **Issues** use them to find matches, and each match says why it is there.

No account is needed. As a guest you get GitHub's limit of 60 requests an hour, which a few research pages can use up. Connecting GitHub in **Settings** raises it to 5,000. It needs a sign-in service, which today you [run yourself](LOCAL_SETUP.md), and the version built for it. The guest version has no such button.

## Pages

| Page      | What it answers                                                           | How to open it                                     |
| --------- | ------------------------------------------------------------------------- | -------------------------------------------------- |
| Discover  | Which repositories fit me?                                                | First icon on the left                             |
| Search    | Which repositories match these filters?                                   | Second icon, or the search field at the top        |
| Issues    | Which open issues could I take, and is someone already on them?           | Third icon                                         |
| Plan      | What do I need to know before I start on this issue?                      | **Plan the work** on an issue                      |
| Research  | What is this project, is it active, and what does it ask of contributors? | Fourth icon, or **Research** on a repository       |
| Review    | What does this pull request change, and what is still open?               | Fifth icon, or **Review this change** in the popup |
| Activity  | What has this person contributed in public?                               | Sixth icon                                         |
| Portfolio | How can I describe that work, with sources?                               | **Write a portfolio** on the Activity page         |
| Saved     | What did I keep or hide?                                                  | Seventh icon                                       |
| Inbox     | What changed in the things I watch?                                       | The bell at the top                                |

## Make a first contribution

1. In **Issues**, choose a language, or select **Only** next to your language when all of GitHub is searched. The line above the results says which filters are active. An issue needs one of the labels, not all of them.
2. On a promising issue, select **Check activity**. It looks for offers in the comments and for linked pull requests. Until then, the card says that this is not checked. An offer or a mention is a sign to look closer, not proof that the issue is taken.
3. Open the issue and select **Plan the work**. **Start here** gives the first local steps in order: set up, run the tests, try an example, find the code. Each command links to the line it comes from. The extension never runs one, so read it first.
4. Look at **What the issue asks for** and **Questions for the maintainer**. The first quotes the issue. The second lists what it leaves open.
5. Ask on GitHub yourself. The extension never writes there.

All of this works as a guest and without AI.

## Watch something

Select **Watch** on a repository, an issue or a pull request. In the **Inbox**, select **Check now** to look for changes.

Nothing runs by itself. If you want that, choose a pace under **When to check**. You can then also turn on browser notifications and set quiet hours. Checks need an open browser, so a change can be hours old when you hear of it. Watching an item ends after 90 days, and one click continues it.

## AI

AI is optional and off unless the service you connect to has a provider. Without one, no page mentions it and nothing is missing. With one, Plan, Review and Portfolio show a **Send** button with the provider's name and exactly what is sent. Nothing is sent before you press it. Answers cite the lines they used. A citation shows where a statement comes from, not that it is right, so check it.

## Your data

Preferences, saved and watched items and goals stay in this browser, separately for each account. They are not synchronized or backed up. **Settings** can delete everything. [The privacy policy](../PRIVACY.md) has the details.

## When something does not work

| What you see                                            | Why, and what to do                                                                                                          |
| ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| "The hourly request limit is used up"                   | GitHub's limit. The page names the time when it ends. Other tools on your network that use GitHub as a guest share it        |
| "Showing a saved copy"                                  | GitHub could not be asked just now. The copy is at most 24 hours old, and its age is on the page                             |
| "No public data for this page"                          | The page is private, moved or deleted. Only public data is read                                                              |
| "The sign-in service could not be reached"              | Start it with `docker compose up -d` in the project folder, and check that `http://localhost:8321/health` answers            |
| "Your GitHub session has ended"                         | Sessions last 8 hours at most and end when the browser closes. Connect again. Your saved items are still there               |
| My saved items are gone after connecting                | Each account has its own list. While it is empty, **Saved** offers to copy the guest's items                                 |
| The sign-in window shows an error from GitHub           | The callback address in the GitHub App must match [the setup guide](LOCAL_SETUP.md#1-register-a-github-app) exactly          |
| No notifications                                        | Check that the Inbox has a pace and the notification option on, that it is not a quiet hour, and that your system shows them |
| A number says "Unavailable"                             | GitHub did not give it. It is never guessed                                                                                  |
| After an update from a folder, the old version is there | Open `chrome://extensions` and select the reload button on OpenSource Lens                                                   |

Still stuck? [Open an issue](https://github.com/YushBytes/OpenSource-Lens/issues/new/choose) with the version, the browser and what you did. For a security problem, use the [private form](../SECURITY.md).
