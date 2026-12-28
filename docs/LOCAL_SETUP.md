# Local setup

The extension works as a guest without any of this. Follow these steps to connect a GitHub account.

You need Node.js 24, Docker, and [uv](https://docs.astral.sh/uv/) if you want to run the service or its tests outside Docker.

## 1. Register a GitHub App

Open [New GitHub App](https://github.com/settings/apps/new) and fill in:

| Field                                                  | Value                                            |
| ------------------------------------------------------ | ------------------------------------------------ |
| GitHub App name                                        | Any unique name, such as `OpenSource Lens (dev)` |
| Homepage URL                                           | `https://github.com/YushBytes/OpenSource-Lens`   |
| Callback URL                                           | `http://localhost:8321/auth/github/callback`     |
| Expire user authorization tokens                       | On                                               |
| Request user authorization (OAuth) during installation | Off                                              |
| Webhook, Active                                        | Off                                              |
| Permissions                                            | Leave every permission at **No access**          |
| Where can this GitHub App be installed?                | Any account                                      |

After you create it, copy the **Client ID** and generate a **client secret**. You do not need a private key, and you do not need to install the app anywhere.

## 2. Configure the service

```sh
cp backend/.env.example backend/.env
```

Fill in the client ID, the client secret and a token key. The file explains each value and is ignored by Git.

## 3. Start it

```sh
docker compose up --build
```

`http://localhost:8321/health` should answer `{"status":"ok"}`. Migrations run at startup.

## 4. Connect

Build and load the extension as described in the [README](../README.md#run-it-locally). Its ID must be `lheaecibbogncgheeogiomgcmkakdbgn`. Open **Settings**, then select **Connect GitHub**.

To remove access, select **Disconnect**, or revoke the app under [Authorized GitHub Apps](https://github.com/settings/apps/authorizations).

## Optional: AI explanations

Every page works without AI. To add explanations and drafts, the service needs an account with a provider. Anthropic is the one supported today. Requests are billed to that account.

1. Create an API key in the [Claude Console](https://platform.claude.com/settings/keys), and set a spending limit there.
2. In `backend/.env`, set `LENS_AI_PROVIDER=anthropic` and `LENS_AI_API_KEY`.
3. Restart the service with `docker compose up -d --build api`.
4. To check the quality of the answers, run `uv run python -m evals.mentor` in `backend/`. It sends eight short made-up requests: issues, changes and a contribution history.

| Setting                          | Default           | Meaning                                  |
| -------------------------------- | ----------------- | ---------------------------------------- |
| `LENS_AI_MODEL`                  | `claude-opus-5-6` | It requires 30-day data retention        |
| `LENS_AI_REQUESTS_PER_DAY`       | 20                | Per account                              |
| `LENS_AI_TOTAL_REQUESTS_PER_DAY` | 200               | For everyone together                    |
| `LENS_AI_CONCURRENT_REQUESTS`    | 4                 | For everyone together                    |
| `LENS_AI_TIMEOUT_SECONDS`        | 120               | The extension gives up after 150 seconds |

## Run the service without Docker

```sh
docker compose up -d db
cd backend
uv sync
uv run alembic upgrade head
uv run uvicorn app.main:create_app --factory --port 8321 --no-access-log --reload
```

Keep `--no-access-log`. Uvicorn's own log would record sign-in codes from callback addresses.

## Deploy the service

See [Deploy the sign-in service](release/DEPLOYMENT.md).
