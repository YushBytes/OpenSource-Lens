# First contribution, version 0.8.0

2026-12-29. **Result: the path from finding an issue to the first local step works as a guest and without AI. The owner has not repeated the trial on this version. Nothing is published or deployed, and no AI request was made.**

The owner tried version 0.7.2 on real issues and reported what went wrong. This record keeps three things apart: what the trial reported, what was reproduced in the code, and what GitHub showed later.

## Confirmed and fixed

| Defect                                                                         | Cause                                                     | Now                                           |
| ------------------------------------------------------------------------------ | --------------------------------------------------------- | --------------------------------------------- |
| The offer "Can I grab this?" on `fsdatalab/quail` issue 299 was missed         | "grab" was not among the known words                      | Recognized, with the exact sentence as a test |
| An offer with a curly apostrophe ("I’d like to work on this") was missed       | Only the straight apostrophe was known                    | Both are read the same way                    |
| Quoted text and "Can I have more details?" counted as offers                   | Quotations were not removed, and the pattern was too wide | Neither counts                                |
| The excerpt was the start of the comment, not the offer                        | The sentence was not kept                                 | The matching sentence is quoted and linked    |
| "No offer" had a check mark although only part of a long conversation was read | Partial and saved copies were not told apart              | The gap is stated, and there is no check mark |
| One failed page discarded all evidence                                         | Both pages had to succeed                                 | The first page is kept and marked as partial  |
| A language chosen earlier kept filtering inside one repository                 | It stayed in the search without a visible control         | One repository is searched whole              |
| The README's own example was not found                                         | Only known tools were recognized, line by line            | Shown, with continued lines joined            |

## Not reproduced

- **A JVM issue under a Python filter.** Every one of 22 projects that GitHub returned for `language:Python` was a Python project. Going from Research to **Find an issue** to **All of GitHub** sets no language, so projects in any language are correct there. The old list also stays visible, dimmed, until the new one arrives. The page now names the active filters, says when the list is from the filters before, and offers **Only Python**.

## Ranking

Issues that nobody has commented on now count as one more kind of match. The reason and the sample of 122 issues are in [How recommendations work](../RECOMMENDATIONS.md#issues). Nothing claims that an issue is small, quick or runs locally.

## What GitHub showed

Read as a guest on 2026-12-29, about 06:00 to 06:40 UTC. This can differ from the trial, and no automated test depends on it.

| Issue                          | Assignee | Offers recognized   | Linked pull requests                        |
| ------------------------------ | -------- | ------------------- | ------------------------------------------- |
| `fsdatalab/quail` 299          | None     | 1 person            | None                                        |
| `sgl-project/sglang` 18427     | None     | 7 people            | 2 open, one of them in a fork, and 4 closed |
| `sgl-project/sglang` 19612     | None     | 2 people            | 3 open, one of them in a fork, and 4 closed |
| `Balu90007/grain-size-stats` 2 | None     | 1 person, the owner | None                                        |

For the last one, Plan shows the editable install, both test commands, the README's sample and the files `cli.py`, `core.py` and `test_core.py`. It quotes the three acceptance criteria and keeps the input of the plot as an open question. The owner asked that question on the issue, and no reply from the team was there yet.

![Plan in light mode](images/first-contribution-plan.png)

![A checked issue in the list](images/first-contribution-issues.png)

![An issue page with an offer](images/first-contribution-issue.png)

![The list in dark mode](images/first-contribution-issues-dark.png)

![Plan in dark mode at 380 pixels](images/first-contribution-plan-narrow-dark.png)

## Requests to GitHub

| Action                   | Before        | Now                                        |
| ------------------------ | ------------- | ------------------------------------------ |
| Show a list of issues    | Searches only | The same. Activity comes from saved copies |
| Check activity on a card | Not possible  | 1, or 2 for a long conversation            |
| Open an issue            | Up to 6       | Up to 6                                    |
| Plan the work            | Up to 10      | Up to 11, for the list of files            |

On two very large repositories, the first Plan took 4 and 5 seconds, and half a second when opened again.

## Checks

| Check                                                             | Result                                                                                                                                |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Unit, browser and service tests                                   | 287, 70 and 132 passed                                                                                                                |
| Connected account                                                 | Tested with a stand-in for GitHub, not with a live account                                                                            |
| Keyboard, accessibility rules, light and dark, 340 to 1700 pixels | Passed in the browser tests                                                                                                           |
| Cancelled, failed, partial and saved checks                       | Each has a test, and none shows an issue as free                                                                                      |
| Package                                                           | `opensource-lens-0.8.0-local.zip`, 678,376 bytes unpacked, SHA-256 `5517347ece08381d7b20d1b2cf830e7de9354a48893260cc17386b05c616809f` |

## Limits

- Offers are recognized in English and by phrase. Some will be missed.
- A guest's own offer is counted like anyone else's, because the extension does not know who the guest is.
- Files are matched by name. In a large repository the right one may not be listed.
- Commands are found only in the README and the contributing guide, not in linked guides.
- GitHub lists only part of the files of extremely large repositories, and the page says so.
