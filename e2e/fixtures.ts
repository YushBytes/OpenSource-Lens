import path from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import {
  test as base,
  chromium,
  expect,
  type BrowserContext,
  type Page,
  type Worker,
} from '@playwright/test';

/** Fixed by the public key in wxt.config.ts. */
export const EXTENSION_ID = 'lheaecibbogncgheeogiomgcmkakdbgn';
export const PRODUCTION_BUILD = path.resolve('.output/chrome-mv3');
const TEST_BUILD = path.resolve('.output/chrome-mv3-e2e');

type Surface = 'popup' | 'sidepanel' | 'options' | 'welcome' | 'dashboard';

interface Fixtures {
  /** Which build to load: the test build talks to the local stand-ins, not to GitHub. */
  build: string;
  context: BrowserContext;
  worker: Worker;
  /** A tab showing a stand-in for github.com. */
  github: Page;
  open: (
    surface: Surface,
    size?: { width: number; height: number },
    /** A workspace address, such as `/search?q=editor`. */
    hash?: string,
  ) => Promise<Page>;
}

/** Another installed Chromium, to test the oldest supported version. */
export const EXECUTABLE = process.env.LENS_E2E_CHROMIUM;

export const test = base.extend<Fixtures>({
  build: [TEST_BUILD, { option: true }],
  context: async ({ build }, use) => {
    const context = await chromium.launchPersistentContext('', {
      channel: 'chromium',
      executablePath: EXECUTABLE,
      args: [
        `--disable-extensions-except=${build}`,
        `--load-extension=${build}`,
      ],
    });
    await context.route('https://github.com/**', (route) =>
      route.fulfill({ contentType: 'text/html', body: '<h1>GitHub</h1>' }),
    );
    await context.route('https://avatars.githubusercontent.com/**', (route) =>
      route.fulfill({
        contentType: 'image/svg+xml',
        body: '<svg xmlns="http://www.w3.org/2000/svg"/>',
      }),
    );
    // The extension opens this tab when installed. Arriving later, it could be mistaken for a window
    // that a test is waiting for.
    await expect
      .poll(() =>
        context.pages().some((p) => p.url().endsWith('/welcome.html')),
      )
      .toBe(true);
    await use(context);
    await context.close();
  },
  worker: async ({ context }, use) => {
    await use(
      context.serviceWorkers()[0] ??
        (await context.waitForEvent('serviceworker')),
    );
  },
  github: async ({ context, worker }, use) => {
    expect(worker.url()).toContain(EXTENSION_ID);
    const page = await context.newPage();
    await page.goto('https://github.com/octo/demo');
    await use(page);
  },
  open: async ({ context, worker }, use) => {
    expect(worker.url()).toContain(EXTENSION_ID);
    const problems: string[] = [];
    await use(
      async (surface, size = { width: 380, height: 760 }, hash = '') => {
        const page = await context.newPage();
        page.on('pageerror', (error) => problems.push(error.message));
        page.on('console', (message) => {
          if (message.type() === 'error') problems.push(message.text());
        });
        await page.setViewportSize(size);
        await page.goto(
          `chrome-extension://${EXTENSION_ID}/${surface}.html#${hash}`,
        );
        return page;
      },
    );
    expect(problems).toEqual([]);
  },
});

/** Opens a surface that describes the GitHub tab, as if it sat beside that tab. */
export async function openBeside(
  github: Page,
  open: Fixtures['open'],
  surface: 'popup' | 'sidepanel',
) {
  const page = await open(surface);
  await github.bringToFront();
  return page;
}

/** Completes GitHub's sign-in window by following one of the stand-in's links. */
export async function signIn(
  context: BrowserContext,
  page: Page,
  choice: string,
  button = 'Connect GitHub',
) {
  const opened = context.waitForEvent('page');
  await page.getByRole('button', { name: button }).click();
  const window = await opened;
  await window.getByRole('link', { name: choice }).click();
}

export async function expectAccessible(page: Page) {
  // Text that is still fading in has too little contrast for a moment.
  await page.waitForFunction(() =>
    document
      .getAnimations()
      .every(
        (a) =>
          a.playState !== 'running' ||
          a.effect?.getTiming().iterations === Infinity,
      ),
  );
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(
    violations.map(({ id, nodes }) => ({ id, html: nodes.map((n) => n.html) })),
  ).toEqual([]);
}

export { expect };
