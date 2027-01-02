# Release guide

**Status: NOT PUBLISHED.** Nothing here runs by itself. Registration, payment, legal statements, deployment and submission are decisions for the owner.

## Make a package

```sh
npm ci
npm run package -- --guest
```

There are three kinds of package, from the same source:

| Command                      | File         | For                                                                   |
| ---------------------------- | ------------ | --------------------------------------------------------------------- |
| `npm run package -- --guest` | `-guest.zip` | Everyone. No sign-in and no service. To load by hand or for the store |
| `npm run package`            | `-local.zip` | Development. Connects to a service on `localhost`                     |
| `npm run package -- --store` | `-store.zip` | The store, with sign-in. Needs `WXT_API_URL` and a deployed service   |

Each command builds the extension, checks permissions, content policy, remote code, secrets, size and license notices, and writes `opensource-lens-<version>-<kind>.zip` with its SHA-256 checksum to `.output/release`.

The guest package has no `identity` permission and can reach only `api.github.com` and GitHub's profile pictures. Its pages never mention connecting an account.

To list every component with its license, for a security review, write a CycloneDX bill of materials for each part:

```sh
npm sbom --omit dev --sbom-format cyclonedx > .output/release/extension.cdx.json
cd backend && uv export --no-dev --frozen --format cyclonedx1.5 -o ../.output/release/service.cdx.json
```

The same commit gives the same file on the same Node.js version. CI runs these checks on every push. It uploads nothing.

For a store package with sign-in, name the deployed service:

```powershell
$env:WXT_API_URL = 'https://<your host>'; npm run package -- --store
```

This writes `opensource-lens-<version>-store.zip`. The script refuses an address without HTTPS, and leaves out the manifest's `key`, which the store does not accept. The address is part of the package: another host name needs another package.

With a name that cannot be public, such as `https://lens.example`, the same command writes `-rehearsal.zip`. It tests the build path only. **Never upload it.**

## Publish the guest version first (owner)

This is the recommended start. It costs the registration fee only, and nothing has to be hosted.

1. [Register as a Chrome Web Store developer](https://developer.chrome.com/docs/webstore/register). There is a one-time fee, 5 US dollars when last checked. Two-step verification is required, and the account's email address cannot be changed later.
2. In the [dashboard](https://chrome.google.com/webstore/devconsole), select **New item** and upload `opensource-lens-<version>-guest.zip`.
3. Fill in the listing and privacy tabs from the [draft listing](STORE_LISTING.md), and read [PRIVACY.md](../../PRIVACY.md) as a statement that you make.
4. Submit as **Private** with yourself as a trusted tester, install it from the store, and run the smoke test without step 8. Then change it to **Public**.

Sign-in can follow later as an update of the same item: follow the steps below from step 2, with the ID the item already has. The `identity` permission shows no warning, so the update does not disable the extension. Saved items stay.

## Publish with sign-in (owner)

The store gives the extension its ID when a draft is created, and the service must know that ID. So the order matters.

1. [Register as a Chrome Web Store developer](https://developer.chrome.com/docs/webstore/register). There is a one-time fee, 5 US dollars when last checked. Two-step verification is required, and the account's email address cannot be changed later, so choose the Google account with care.
2. Choose the service's host name, one that you will keep. Make the store package for it.
3. In the [dashboard](https://chrome.google.com/webstore/devconsole), select **New item** and upload the ZIP. Do not submit it yet. The store now gives the item its ID, 32 letters. Copy it.
4. [Deploy the service](DEPLOYMENT.md) with that ID in `LENS_EXTENSION_IDS` and a production GitHub App. Until the service allows this ID, it refuses every sign-in from the extension.
5. Fill in the listing and privacy tabs from the [draft listing](STORE_LISTING.md). Read [PRIVACY.md](../../PRIVACY.md) as a legal statement that you make, and correct it if it does not match how you run the service.
6. To test sign-in before release, set the visibility to **Private**, add yourself as a trusted tester, and submit. A private item is reviewed too, which usually takes a few days. Then install it from the store. Run the smoke test below.
7. Change the visibility to **Public** and submit for review. To choose the moment yourself, turn off publishing right after the review. You then have 30 days to publish. A fix needs a higher `version`, because the store accepts each one once.

To load a development build under the published ID, copy the public key from the dashboard's **Package** tab into `PUBLIC_KEY` in `wxt.config.ts`.

## Update

1. Raise `version` in `package.json` and describe the change in `CHANGELOG.md`.
2. Run every check in [Development standards](../DEVELOPMENT_STANDARDS.md), then make the store package.
3. Deploy the service first if it changed. It must keep working with the version people have, because browsers update over days.
4. Upload the ZIP under **Package** and submit. A new permission that shows a warning disables the extension until each person accepts it, so avoid that. An optional permission, asked for when it is needed, does not.

To go back, use the dashboard's rollback, or submit the old code with a higher version number.

Uploads can be automated later with the [Chrome Web Store API](https://developer.chrome.com/docs/webstore/using-api) from a protected GitHub environment that needs your approval. This is not set up, because it needs credentials that only the owner can create.

## Smoke test

1. Install the ZIP. The welcome page opens once.
2. On a GitHub repository, the popup and side panel describe it.
3. Set preferences. Discover and Issues show matches with reasons.
4. Save a repository and an issue, restart the browser, and find both under Saved.
5. Open Activity for your username and export a CSV.
6. Plan an issue, review a pull request, and write a portfolio.
7. Watch a pull request. In the Inbox, choose a pace, allow notifications and select **Check now**. Then turn watching off.
8. Connect GitHub, check that the name appears, and disconnect.
9. Select **Delete all local data**. Saved and the Inbox are empty.

## Supported browsers

Chrome 159 or later on desktop. That is the oldest version that all browser tests passed on, on 2026-12-29 with 0.8.0: Chromium 159.0.8154.6. They also run in the newer Chromium that Playwright installs. Chrome updates itself, so few people have an older one.

On 2027-01-02 the guest build of 0.8.1 was also tried by script in the installed Google Chrome 159.0.8154.113, Microsoft Edge 159.0.4402.78 and Brave 159.1.101.68 on Windows: the welcome page, the toolbar popup, the docked side panel, and the whole path from preferences to a plan, with live data. Background checks over hours and system notifications were not tried there. Other Chromium browsers are not tested. Firefox and Safari are not supported.

To support an older version, run the browser tests with it first, then change `minimum_chrome_version` in `wxt.config.ts`:

```sh
LENS_E2E_CHROMIUM="/path/to/chrome" npm run test:e2e
```
