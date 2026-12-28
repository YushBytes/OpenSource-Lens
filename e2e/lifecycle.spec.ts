import { cp, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium, expect, test } from '@playwright/test';
import { EXECUTABLE, EXTENSION_ID, PRODUCTION_BUILD } from './fixtures';

const page = (name: string) => `chrome-extension://${EXTENSION_ID}/${name}`;

test('an update keeps saved data and does not greet again, and removal works', async () => {
  const build = test.info().outputPath('build');
  await cp(PRODUCTION_BUILD, build, { recursive: true });
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    executablePath: EXECUTABLE,
    args: [`--disable-extensions-except=${build}`, `--load-extension=${build}`],
  });
  const greetings = () =>
    context.pages().filter((p) => p.url() === page('welcome.html')).length;
  await expect.poll(greetings).toBe(1);

  const workspace = await context.newPage();
  await workspace.goto(page('dashboard.html'));
  // What version 0.1.0 stored: it knew no issues and no goals.
  await workspace.evaluate(() =>
    chrome.storage.local.set({
      'library:v1:guest': {
        saved: [],
        profile: {
          languages: ['Rust'],
          topics: [],
          level: 'some',
          categories: [],
          goals: [],
        },
      },
    }),
  );

  const file = path.join(build, 'manifest.json');
  const manifest = JSON.parse(await readFile(file, 'utf8')) as object;
  await writeFile(file, JSON.stringify({ ...manifest, version: '99.0.0' }));
  const manager = await context.newPage();
  await manager.goto('chrome://extensions');
  // Chromium reads changed files again only in developer mode.
  await manager.evaluate(
    'chrome.developerPrivate.updateProfileConfiguration({ inDeveloperMode: true })',
  );
  await workspace.evaluate(() => {
    setTimeout(() => {
      chrome.runtime.reload();
    }, 50);
  });
  const installed = () =>
    manager.evaluate<string[]>(
      'chrome.developerPrivate.getExtensionsInfo().then((all) => all.map((e) => e.version))',
    );
  await expect.poll(installed).toEqual(['99.0.0']);

  // Reloading closes the extension's own tabs, the first greeting included.
  const updated = await context.newPage();
  await updated.goto(page('dashboard.html#/preferences'));
  await expect(
    updated.getByRole('button', { name: 'Remove Rust' }),
  ).toBeVisible();
  expect(greetings()).toBe(0);

  // Removing it from outside would wait for Chromium's own confirmation.
  await updated.evaluate(() => {
    setTimeout(() => {
      void chrome.management.uninstallSelf({ showConfirmDialog: false });
    }, 50);
  });
  await expect.poll(installed).toEqual([]);
  await context.close();
});
