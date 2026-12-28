# Release guide

**Status: NOT PUBLISHED.** Nothing here runs by itself. Registration, payment, legal statements, deployment and submission are decisions for the owner.

## Make a package

```sh
npm ci
npm run package
```

This builds the extension, checks permissions, content policy, remote code, secrets, size and license notices, and writes to `.output/release`:

- `opensource-lens-<version>-local.zip`, to unpack and load by hand. It connects to a service on `localhost`.
- its SHA-256 checksum.

The same commit gives the same file on the same Node.js version. CI runs these checks on every push. It uploads nothing.

For the store, name the deployed service:

```powershell
$env:WXT_API_URL = 'https://<your host>'; npm run package -- --store
```

The script refuses an address without HTTPS, and leaves out the manifest's `key`, which the store does not accept.

## Publish for the first time (owner)

The store gives the extension its ID when a draft is created, and the service must know that ID. So the order matters.

1. [Register as a Chrome Web Store developer](https://developer.chrome.com/docs/webstore/register). There is a one-time fee, 5 US dollars when last checked. Turn on two-step verification for the Google account.
2. Choose the service's host name. Make the store package for it.
3. In the [dashboard](https://chrome.google.com/webstore/devconsole), select **New item** and upload the ZIP. Do not submit it yet. Note the item's ID.
4. [Deploy the service](DEPLOYMENT.md) with that ID in `LENS_EXTENSION_IDS`.
5. Fill in the listing and privacy tabs from the [draft listing](STORE_LISTING.md). Read [PRIVACY.md](../../PRIVACY.md) as a legal statement that you make, and correct it if it does not match how you run the service.
6. To test sign-in before release, set the visibility to **Private**, add yourself as a trusted tester, submit, and install it from the store. Run the smoke test below.
7. Change the visibility to **Public** and submit for review. Publish when it is approved.

To load a development build under the published ID, copy the public key from the dashboard's **Package** tab into `PUBLIC_KEY` in `wxt.config.ts`.

## Update

1. Raise `version` in `package.json` and describe the change in `CHANGELOG.md`.
2. Run every check in [Development standards](../DEVELOPMENT_STANDARDS.md), then make the store package.
3. Deploy the service first if it changed. It must keep working with the version people have, because browsers update over days.
4. Upload the ZIP under **Package** and submit. A new permission disables the extension until each person accepts it, so avoid that.

To go back, use the dashboard's rollback, or submit the old code with a higher version number.

Uploads can be automated later with the [Chrome Web Store API](https://developer.chrome.com/docs/webstore/using-api) from a protected GitHub environment that needs your approval. This is not set up, because it needs credentials that only the owner can create.

## Smoke test

1. Install the ZIP. The welcome page opens once.
2. On a GitHub repository, the popup and side panel describe it.
3. Set preferences. Discover and Issues show matches with reasons.
4. Save a repository and an issue, restart the browser, and find both under Saved.
5. Open Activity for your username and export a CSV.
6. Connect GitHub, check that the name appears, and disconnect.
7. Select **Delete all local data**. Saved is empty.

## Supported browsers

Chrome 123 or later on desktop. Tests run in the Chromium version that Playwright installs. Edge, Brave and other Chromium browsers can load the package but are not tested. Firefox and Safari are not supported.
