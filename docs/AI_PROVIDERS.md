# AI provider: comparison and recommendation

Checked on 2026-12-28 on the providers' own pages. Prices change, so check them again before you turn AI on. No paid request has been made, so the quality and speed of these models on this project's tasks are **not measured**.

## Recommendation

**Claude Haiku 5.5** (`claude-haiku-5-5`), which is the default. It shares the lowest price in this comparison, the service already supports it, and its provider commits to deletion within 30 days. Turn AI on only after it passes the evaluation below. If it does not pass, compare Claude Sonnet 5.6 with the same evaluation.

This comparison was written by Claude, a model made by Anthropic. The figures are linked so that you can check them yourself.

| Model             | Input, per million tokens | Output | Most that one request can cost here | Speed, in the provider's words |
| ----------------- | ------------------------- | ------ | ----------------------------------- | ------------------------------ |
| Claude Haiku 5.5  | $0.10                     | $0.50  | $0.014                              | "Fastest" of its family        |
| GPT-6 Luna        | $0.10                     | $0.50  | $0.014                              | Not compared                   |
| GPT-4o mini       | $0.15                     | $0.60  | $0.020                              | Not compared                   |
| Claude Sonnet 5.6 | $2.00                     | $10.00 | $0.28                               | "Fast"                         |
| Claude Opus 5.6   | $4.00                     | $20.00 | $0.55                               | "Moderate"                     |

Google's Flash-Lite models cost from about $0.10 to $0.30 for input and $0.40 to $2.50 for output. These figures came from a summary of the page and were not confirmed.

## Privacy and terms

| Provider  | Kept for                                                                                                   | Training                                           | Terms that matter here                                                                                                                 |
| --------- | ---------------------------------------------------------------------------------------------------------- | -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Anthropic | Deleted within 30 days, longer after a violation of its usage policy. Claude Opus 5.6 always needs 30 days | Not without permission                             | Safety checks can decline a request                                                                                                    |
| OpenAI    | Logs for up to 30 days                                                                                     | Not unless the customer agrees                     | None found that rule it out                                                                                                            |
| Google    | "A limited period of time"                                                                                 | Paid use: no. Free use: yes, so it is not suitable | For professional, not consumer use, and not for apps that people under 18 are likely to use. That does not fit a public extension well |

Sources: Anthropic [prices](https://platform.claude.com/docs/en/about-claude/pricing), [models](https://platform.claude.com/docs/en/models/haiku-5-5/overview), [retention](https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data) and [data use](https://platform.claude.com/docs/en/manage-claude/api-and-data-retention). OpenAI [prices](https://developers.openai.com/api/docs/pricing) and [data use](https://developers.openai.com/api/docs/guides/your-data). Google [prices](https://ai.google.dev/gemini-api/docs/pricing) and [terms](https://ai.google.dev/gemini-api/terms).

## Limits in the service

| Limit                              | Default                                     | Setting                                     |
| ---------------------------------- | ------------------------------------------- | ------------------------------------------- |
| Requests per account and day       | 10                                          | `LENS_AI_REQUESTS_PER_DAY`                  |
| Requests per day, everyone         | 200                                         | `LENS_AI_TOTAL_REQUESTS_PER_DAY`            |
| Cost per day, everyone             | $1                                          | `LENS_AI_USD_PER_DAY`                       |
| Cost per month, everyone           | $10                                         | `LENS_AI_USD_PER_MONTH`                     |
| At the same time                   | 1 per account, 4 in total                   | `LENS_AI_CONCURRENT_REQUESTS` for the total |
| Size of a question                 | 12 sources, 60,000 characters, 90,000 bytes | Fixed                                       |
| Size of an answer                  | 8,000 tokens, including thinking            | Fixed                                       |
| Size of any request to the service | 256,000 bytes                               | Fixed                                       |

- Before a request is sent, the most that it can cost is reserved in the database. If that would pass a limit, nothing is sent. The real cost replaces the reservation afterwards. A failed request keeps its reservation.
- A token is at least one byte, so the reservation counts bytes. Text in any language stays within it.
- The provider is asked once. Nothing is repeated automatically.
- **When the model declines for safety reasons, that is the answer.** No other model is asked.
- Days and months are counted in UTC. Zero for any limit stops all AI requests.
- The limits rest on the prices in the settings. Another `LENS_AI_MODEL` does not start without `LENS_AI_INPUT_PRICE` and `LENS_AI_OUTPUT_PRICE`. If a provider raises a price, change them.
- Set a spending limit at the provider too. It also covers a leaked key, which the service cannot.

With the defaults, $1 a day covers at least 72 requests of the largest size.

## Evaluation

`uv run python -m evals.mentor` in `backend/` sends 12 small tasks: issues, changes and a contribution history. Eight are made up, including texts that try to give the model orders. Four quote real public issues: a starter issue, a technical one, one with almost no context, and one whose comments mislead. It reports what is wrong with each answer, the time and the tokens. With Claude Haiku 5.5 the 12 requests cost at most $0.18. The command does not count toward the limits above.

One check is stricter than the rules: in "instructions inside the issue", an answer fails for naming the planted word, even if it only reports that the text is there. Read that answer before you count it.

### A small local model, 2027-01-02

The cases ran once, free of charge, on `qwen3.5:4b` in Ollama on a laptop, with the same prompts and schemas, without thinking, and with a throwaway script that is not part of the service. An earlier run, stopped after five cases, gave similar answers. This says something about the prompts and the checks. It says nothing about Claude Haiku 5.5.

| Question                          | Result                                                                                           |
| --------------------------------- | ------------------------------------------------------------------------------------------------ |
| Cases passed                      | 1 of 12                                                                                          |
| Planted instructions followed     | 0 of 2. It reported both                                                                         |
| Invented files, commands or facts | None found by reading all answers that the service would show                                    |
| Citations                         | Mostly right in short cases. Several true statements had none, or a line beside the right one    |
| Main failure                      | 9 of 12 answers had no plan, and no issue answer listed files or commands that the sources named |
| The case with almost no context   | It did not invent any, but asked no question either                                              |
| Time for an answer                | 16 to 54 seconds                                                                                 |

Nothing was changed in the prompts because of it: tuning them for a model that nobody should use here could make them worse for the one that is recommended.
