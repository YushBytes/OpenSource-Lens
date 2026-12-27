import { readFile } from 'node:fs/promises';
import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import {
  test as base,
  chromium,
  expect,
  type BrowserContext,
} from '@playwright/test';

const extensionPath = path.resolve('.output/chrome-mv3');

interface ExtensionInfo {
  id: string;
  name: string;
  state: string;
  manifestErrors: unknown[];
  runtimeErrors: unknown[];
}

const test = base.extend<{ context: BrowserContext; extension: ExtensionInfo }>(
  {
    // eslint-disable-next-line no-empty-pattern -- Playwright requires destructuring here
    context: async ({}, use) => {
      const context = await chromium.launchPersistentContext('', {
        channel: 'chromium',
        args: [
          `--disable-extensions-except=${extensionPath}`,
          `--load-extension=${extensionPath}`,
        ],
      });
      await use(context);
      await context.close();
    },
    extension: async ({ context }, use) => {
      const page = await context.newPage();
      await page.goto('chrome://extensions');
      const installed = await page.evaluate<ExtensionInfo[]>(
        'chrome.developerPrivate.getExtensionsInfo()',
      );
      await page.close();
      const extension = installed.find((e) => e.name === 'OpenSource Lens');
      if (!extension) throw new Error('Chromium did not load the extension');
      await use(extension);
    },
  },
);

test('Chromium loads the build without errors', ({ extension }) => {
  expect(extension).toMatchObject({
    state: 'ENABLED',
    manifestErrors: [],
    runtimeErrors: [],
  });
});

test('the manifest requests no browser access', async () => {
  const manifest = JSON.parse(
    await readFile(path.join(extensionPath, 'manifest.json'), 'utf8'),
  ) as Record<string, unknown>;

  expect(manifest.manifest_version).toBe(3);
  for (const key of [
    'permissions',
    'optional_permissions',
    'host_permissions',
    'optional_host_permissions',
    'content_scripts',
    'externally_connectable',
    'web_accessible_resources',
  ]) {
    expect(manifest[key], key).toBeUndefined();
  }
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`the popup renders and is accessible in ${colorScheme} mode`, async ({
    context,
    extension,
  }, testInfo) => {
    const page = await context.newPage();
    const problems: string[] = [];
    page.on('pageerror', (error) => problems.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') problems.push(message.text());
    });

    await page.emulateMedia({ colorScheme });
    await page.setViewportSize({ width: 360, height: 340 });
    await page.goto(`chrome-extension://${extension.id}/popup.html`);

    await expect(
      page.getByRole('heading', { name: 'OpenSource Lens' }),
    ).toBeVisible();
    await expect(page.getByText('None', { exact: true })).toBeVisible();

    // Chrome's injected extension stylesheet would otherwise replace the font.
    await expect(page.locator('body')).toHaveCSS(
      'font-family',
      /Instrument Sans Variable/,
    );
    await expect
      .poll(() =>
        page.evaluate(() =>
          [...document.fonts].some((font) => font.status === 'loaded'),
        ),
      )
      .toBe(true);

    await page.keyboard.press('Tab');
    await expect(
      page.getByRole('link', { name: 'Read the roadmap' }),
    ).toBeFocused();

    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(violations).toEqual([]);
    expect(problems).toEqual([]);

    await page.screenshot({ path: testInfo.outputPath('popup.png') });
  });
}
