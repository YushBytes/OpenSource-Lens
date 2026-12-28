import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { EXTENSION_ID, expect, PRODUCTION_BUILD, test } from './fixtures';

test.use({ build: PRODUCTION_BUILD });

test('Chromium loads the production build without errors', async ({
  context,
}) => {
  const page = await context.newPage();
  await page.goto('chrome://extensions');
  const installed = await page.evaluate(
    'chrome.developerPrivate.getExtensionsInfo()',
  );
  expect(installed).toMatchObject([
    {
      id: EXTENSION_ID,
      name: 'OpenSource Lens',
      state: 'ENABLED',
      manifestErrors: [],
      runtimeErrors: [],
    },
  ]);
});

test('the manifest requests only documented access', async () => {
  const manifest = JSON.parse(
    await readFile(path.join(PRODUCTION_BUILD, 'manifest.json'), 'utf8'),
  ) as Record<string, unknown>;

  expect(manifest).toMatchObject({
    manifest_version: 3,
    permissions: ['identity', 'storage', 'sidePanel', 'alarms'],
    optional_permissions: ['notifications'],
    host_permissions: ['https://github.com/*'],
    // Simpler than the mark in `icons`, which blurs at this size.
    action: {
      default_icon: { 16: 'icon/toolbar-16.png', 32: 'icon/toolbar-32.png' },
    },
  });
  for (const key of [
    'optional_host_permissions',
    'content_scripts',
    'externally_connectable',
    'web_accessible_resources',
  ]) {
    expect(manifest[key], key).toBeUndefined();
  }
});

test('opens the welcome page once, in our own font', async ({
  context,
  worker,
}) => {
  const url = new URL('/welcome.html', worker.url()).href;
  await expect
    .poll(() => context.pages().filter((page) => page.url() === url))
    .toHaveLength(1);
  const welcome = await context.newPage();
  await welcome.goto(url);
  // Chrome's injected extension stylesheet would otherwise replace the font.
  await expect(welcome.locator('body')).toHaveCSS(
    'font-family',
    /Figtree Variable/,
  );
});

test('the toolbar button opens the popup', async ({ context, worker }) => {
  const page = await context.newPage();
  await page.goto('https://github.com/settings');
  await page.bringToFront();
  await worker.evaluate(() => chrome.action.openPopup());
  const open = () =>
    worker.evaluate(async () => {
      const found = await chrome.runtime.getContexts({
        contextTypes: ['POPUP'],
      });
      return found.map(({ documentUrl }) => documentUrl);
    });
  await expect
    .poll(open)
    .toEqual([`chrome-extension://${EXTENSION_ID}/popup.html`]);
});
