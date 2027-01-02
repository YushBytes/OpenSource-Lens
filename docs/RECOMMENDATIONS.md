# How recommendations work

Recommendations are deterministic. There is no AI, no hidden score and no profile on a server. The same preferences and the same GitHub answers always give the same order. The code is in `src/lib/recommend.ts` and `src/lib/github/discover.ts`.

## 1. Find candidates

Your preferences become GitHub repository searches. Each search asks for:

- any of your languages
- one topic: an interest of yours, or the main topic of a kind of project you chose
- an open issue labeled `good first issue` or `help wanted`
- a push within 90 days, or 7 days if you want a very active project
- at least 10 stars, or 10 to 1,000 if you want a smaller project
- public and not archived

Your experience decides the label. New contributors get good first issues, experienced ones get help wanted issues, and everyone else gets both. A goal can add the other label.

GitHub cannot search for "any of these topics", so each topic needs its own search. Guests get at most 4 searches per refresh and connected accounts 8, which stays within GitHub's limits of 10 and 30 per minute. Each search returns up to 50 repositories. Results are reused for an hour unless you refresh.

## 2. Collect evidence

Each repository is checked against what you asked for. A match counts only when GitHub's data proves it.

| Match        | Proof                                                                 |
| ------------ | --------------------------------------------------------------------- |
| Language     | Its main language is one of yours                                     |
| Interests    | It lists one of your interests as a topic                             |
| Kind         | It lists one of the topics we group under a kind of project           |
| Contributing | GitHub returned it for a search that required one of the issue labels |
| Activity     | Code was pushed in the past 7 days                                    |

The card shows how many of the kinds you asked for were met, and states each one in words. A missing language or push date is not a match, and it is never guessed.

## 3. Order

1. Most kinds of match
2. Most interests matched
3. Both issue labels before one
4. Latest push
5. Repository ID, so ties never move

Every kind counts the same. We have no evidence that one matters more, so there are no weights. The best 24 are kept.

**Stars never affect the order.** They show popularity, not quality.

## Limits

- GitHub chooses which 50 repositories each search returns, and that choice tends to favor popular ones. Stars therefore still influence what can appear, even though they do not influence the order.
- With many interests, only the first few are searched in one refresh. All of them count as evidence.
- Topics and labels are set by maintainers. A project that uses neither well can be missed.
- "Good first issue" means that the label exists on an open issue. The issue may already be taken.
- Recent pushes show activity. They do not show whether maintainers answer newcomers.
- Issue labels appear in the reasons only when a search required them, so a card may list one label when the project has both.

## Issues

Issue matching follows the same rules, in `src/lib/match.ts` and `src/lib/github/issues.ts`. The search filters choose the candidates. Each one is then checked against:

| Match        | Proof                                                                                      |
| ------------ | ------------------------------------------------------------------------------------------ |
| Language     | Its project is mainly written in one of your languages                                     |
| Interests    | One of your interests is a topic of the project, a label, or a whole word in the title     |
| Contributing | A label asks for outside help, such as `good first issue`, `help wanted` or `up-for-grabs` |
| Free         | It is open and has no assignee on GitHub                                                   |
| Quiet        | It is open and nobody has commented                                                        |
| Activity     | It was updated in the past 30 days                                                         |

The order is: most kinds of match, most interests matched, latest update, then issue ID. "Best match" compares the 50 most recently updated issues of each search and shows at most 3 per project, so that one busy project cannot fill the page. The page says how many were left out.

**Why quiet counts.** Issues that match equally well are ordered by their latest update, and a comment is an update. Issues under discussion, which are often large or already claimed, therefore used to rise above specific ones that nobody had touched. On 2026-12-29 we read the conversations of 122 open issues labeled `good first issue` or `help wanted`:

| Comments  | Issues | With a recognized offer or an open pull request |
| --------- | ------ | ----------------------------------------------- |
| 0         | 65     | 8                                               |
| 1 to 2    | 36     | 29                                              |
| 3 to 5    | 8      | 6                                               |
| 6 or more | 13     | 11                                              |

This is one small sample from one day. It supports looking at quiet issues first. It does not show that a quiet issue is small, wanted or free, and the page never says so.

- **Left out:** issues titled exactly "Dependency Dashboard". Update bots keep them open as their own list, often labeled "help wanted". On 2027-01-02 GitHub had 44 such open issues, and they rose to the top because nobody comments on them.
- **Difficulty** is shown only when a label states it. Otherwise it is "not stated"; it is never guessed.
- **Labels** are any of: an issue needs one of the chosen labels, not all. The same holds for languages. The line above the results states every active filter in words. A language never applies inside one repository, because the whole repository is wanted there.
- **Free** means only that GitHub shows no assignee. It is not a promise.

### Who is on it

Three kinds of evidence are kept apart, and none of them changes the order:

| Evidence            | What it means                                                                                                                |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Assignee            | GitHub's own field. Many projects never use it.                                                                              |
| Offer               | A comment reads like an offer to do the work. The matching sentence is quoted and linked. It is a signal, not an assignment. |
| Linked pull request | A pull request mentions the issue. It may cover all of it, a part, or nothing.                                               |

Offers are recognized by phrase, in English, in `src/lib/offer.ts`. Quoted text, code, questions about something else and guesses about other people do not count. The rules miss some offers, so the page asks people to read the conversation too.

A list never loads conversations. A card shows what was read before, or says that nothing is checked yet and offers **Check activity**. "Nothing found" appears only next to how many events were read, and with a warning when the conversation was read in part, came from a saved copy, or changed since. A failed check says that it failed.

- Hidden issues never appear. Someone else's comments, popularity and stars do not affect the order.
