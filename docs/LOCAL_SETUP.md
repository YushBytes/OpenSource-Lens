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

There is no hosted service yet. A deployment needs:

- HTTPS, with `LENS_PUBLIC_URL` set to the public address and the same callback URL in the GitHub App.
- `LENS_EXTENSION_IDS` set to the published extension's ID.
- An extension built with `WXT_API_URL` set to that address.
- `FORWARDED_ALLOW_IPS` set to the proxy's address, so rate limits see real client addresses.
- One worker process. Rate limits are counted in memory; see `RateLimiter` before scaling out.
