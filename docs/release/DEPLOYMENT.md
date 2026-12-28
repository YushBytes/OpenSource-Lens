# Deploy the sign-in service

**Status: not deployed.** People who only browse as guests do not need it. Connecting a GitHub account does: the service holds the GitHub client secret, which an extension can never contain. A service on `localhost` works only for the person who runs it.

[`deploy/compose.yaml`](../../deploy/compose.yaml) runs everything on one small Linux server: Caddy for HTTPS, the service and PostgreSQL. It was rehearsed on a local machine on 2026-12-28. See [the Phase 6 report](../acceptance/phase-6.md).

## You need

- A server with Docker, with ports 80 and 443 open. 1 CPU and 1 GB of memory are enough for the service itself.
- A host name whose DNS points to the server.
- The extension ID from the Chrome Web Store. See the [release guide](RELEASE.md).

**Cost.** The software is free. As of December 2026, the smallest shared servers cost roughly 6 euros a month ([example](https://www.hetzner.com/cloud/cost-optimized)). A domain name costs extra. Managed platforms also work if they give a container HTTPS, PostgreSQL and exactly one running instance. Check current prices before you choose; nothing has been bought.

With AI turned on, each request is billed by the provider. With the default model at 4 US dollars per million input tokens and 20 per million output tokens (December 2026), one request costs at most about 0.40 dollars: up to 60,000 characters of sources, taken as 20,000 tokens, and at most 16,000 tokens of answer. The default limit of 200 requests a day then caps the cost at about 80 dollars a day. These are upper bounds from the limits in the code. Typical cost has not been measured, because no provider was connected. Lower `LENS_AI_TOTAL_REQUESTS_PER_DAY` to lower the cap.

## 1. Create a production GitHub App

Follow [Local setup, step 1](../LOCAL_SETUP.md#1-register-a-github-app) for a second app, with these differences:

- Callback URL: `https://<your host>/auth/github/callback`
- Leave every permission at **No access**, as before.

Do not reuse the development app. Its secret has been on a development machine.

## 2. Configure

On the server:

```sh
git clone https://github.com/YushBytes/OpenSource-Lens.git
cd OpenSource-Lens/deploy
cp .env.example .env
chmod 600 .env
```

Fill in `.env`. Create the token key with:

```sh
docker run --rm python:3.13-slim python -c "import base64, os; print(base64.urlsafe_b64encode(os.urandom(32)).decode())"
```

## 3. Start and check

```sh
docker compose up -d --build
docker compose ps
curl https://<your host>/health
```

The last command must answer `{"status":"ok"}`. It also checks the database, so use it for uptime monitoring. Migrations run each time the service starts. Then build the extension for this address and sign in once, as the [release guide](RELEASE.md) describes.

## Update

```sh
git pull
docker compose up -d --build
```

People stay signed in. Requests fail for a few seconds while the service restarts. The extension then says that the service could not be reached, and works again by itself.

## Roll back

```sh
git checkout <the previous version's commit>
docker compose up -d --build
```

If the newer version added a migration, first run `docker compose exec api alembic downgrade <revision>` with the newer version still running. If that fails, delete the database volume: nobody loses anything but their session.

## Back up and restore

The database holds only sessions of at most 8 hours, so losing it means that people sign in again. A backup is optional:

```sh
docker compose exec -T db pg_dump -U lens -Fc lens > lens.dump
docker compose stop api
docker compose exec -T db pg_restore -U lens -d lens --clean --if-exists < lens.dump
docker compose start api
```

A dump contains encrypted tokens. Store it privately and delete it after a day. **Do keep a copy of `.env`** in a password manager.

## Turn on AI explanations (optional)

Set `LENS_AI_PROVIDER=anthropic` and `LENS_AI_API_KEY` in `deploy/.env`, then run `docker compose up -d`. Each request is billed to that key's account. The service stops at 200 requests a day for everyone together, but set a spending limit at the provider as well. [Local setup](../LOCAL_SETUP.md#optional-ai-explanations) explains the key and how to measure answers.

## Rotate secrets

- **Token key:** put a new key first in `LENS_TOKEN_KEYS`, keep the old one second, and run `docker compose up -d`. Remove the old key after 8 hours. If you remove it earlier, the sessions it protected end and people connect again.
- **GitHub client secret:** add a second secret in the GitHub App, change `.env`, run `docker compose up -d`, then delete the old secret.
- **After a leak:** revoke all user tokens in the GitHub App's settings, rotate both, and delete the database volume.

## Logs

`docker compose logs api` shows one JSON line per request: route, status and duration, without personal data. Do not turn on access logs in Caddy or Uvicorn. They would record sign-in codes and what people looked at.

## Limits

Run exactly one `api` container, because rate limits are counted in its memory. With several, each would count alone, so the limits would multiply. AI requests per day are counted in the database and stay correct.

One container is enough for a long time. On a laptop with a stand-in for GitHub, it answered about 200 requests a second with 50 at a time, half of them within 0.23 seconds, with 100,000 sessions stored. Each person may send 300 a minute. If you outgrow it, move the counts in `backend/app/services.py` to PostgreSQL first.
