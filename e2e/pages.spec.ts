import { expect, expectAccessible, openBeside, test } from './fixtures';

test('describes each kind of page and follows in-page navigation', async ({
  github,
  open,
}) => {
  const panel = await openBeside(github, open, 'sidepanel');
  await expect(panel.getByRole('heading', { name: 'demo' })).toBeVisible();
  // 10 open items minus the 4 pull requests GitHub counts among them.
  await expect(
    panel.getByRole('definition').filter({ hasText: /^6$/ }),
  ).toBeVisible();
  await expect(panel.getByText('75%')).toBeVisible();

  const go = (path: string) =>
    github.evaluate((to) => {
      history.pushState(null, '', to);
    }, path);
  await go('/octo/demo/issues/7');
  await expect(panel.getByRole('heading', { name: 'Title 7' })).toBeVisible();
  await expect(panel.getByText('first contribution here')).toBeVisible();
  await go('/octo/demo/pull/8');
  await expect(panel.getByText('Draft pull request')).toBeVisible();
  await expect(panel.getByText('120 added, 30 removed')).toBeVisible();
  await go('/octocat');
  await expect(
    panel.getByRole('heading', { name: 'The Octocat' }),
  ).toBeVisible();
  await go('/settings/profile');
  await expect(panel.getByText('Nothing to describe')).toBeVisible();
  await github.goBack();
  await expect(
    panel.getByRole('heading', { name: 'The Octocat' }),
  ).toBeVisible();
});

test('notices a tab change while the panel is starting', async ({
  context,
  github,
  open,
}) => {
  // Freezes the panel just after its first question about the active tab.
  await context.addInitScript(() => {
    if (!location.pathname.endsWith('/sidepanel.html')) return;
    const query = chrome.tabs.query.bind(chrome.tabs);
    let asked = false;
    chrome.tabs.query = (info: Parameters<typeof query>[0]) => {
      const answer = query(info);
      if (!asked) {
        asked = true;
        console.log('asked');
        const end = performance.now() + 700;
        while (performance.now() < end);
      }
      return answer;
    };
  });
  const asked = context.waitForEvent('console', (m) => m.text() === 'asked');
  const opening = open('sidepanel');
  await asked;
  await github.bringToFront();
  const panel = await opening;
  await expect(panel.getByRole('heading', { name: 'demo' })).toBeVisible();
});

test('the popup opens the real side panel', async ({
  github,
  open,
  worker,
}) => {
  const popup = await openBeside(github, open, 'popup');
  await popup.getByRole('button', { name: 'Open full details' }).click();
  await expect
    .poll(() =>
      worker.evaluate(async () => {
        const found = await chrome.runtime.getContexts({
          contextTypes: ['SIDE_PANEL'],
        });
        return found.length;
      }),
    )
    .toBe(1);
});

test('leaves the GitHub page untouched', async ({ github, open }) => {
  const before = await github.content();
  const panel = await openBeside(github, open, 'sidepanel');
  await expect(panel.getByRole('heading', { name: 'demo' })).toBeVisible();
  expect(await github.content()).toBe(before);
});

test('explains a missing page', async ({ github, open }) => {
  await github.goto('https://github.com/octo/missing');
  const panel = await openBeside(github, open, 'sidepanel');
  await expect(panel.getByText('No public data for this page')).toBeVisible();
});

test('shows missing details as unavailable', async ({ github, open }) => {
  await github.goto('https://github.com/octo/partial');
  const panel = await openBeside(github, open, 'sidepanel');
  await expect(panel.getByRole('heading', { name: 'partial' })).toBeVisible();
  await expect(panel.getByText('Unavailable').first()).toBeVisible();
});

test('explains the rate limit and stops asking', async ({ github, open }) => {
  await github.goto('https://github.com/octo/limited');
  const panel = await openBeside(github, open, 'sidepanel');
  const message = panel.getByText('The hourly request limit is used up');
  await expect(message).toBeVisible();
  await expect(panel.getByText('0 of 60 requests left')).toBeVisible();
  await github.goto('https://github.com/octo/demo');
  await expect(message).toBeVisible();
});

test('reports a timeout and lets the user try again', async ({
  github,
  open,
}) => {
  await github.goto('https://github.com/octo/slow');
  const panel = await openBeside(github, open, 'sidepanel');
  await expect(panel.getByText('GitHub took too long to answer')).toBeVisible({
    timeout: 15_000,
  });
  await expect(panel.getByRole('button', { name: 'Try again' })).toBeVisible();
});

test('shows a saved copy offline, then recovers', async ({
  context,
  github,
  open,
}) => {
  const panel = await openBeside(github, open, 'sidepanel');
  await expect(panel.getByRole('heading', { name: 'demo' })).toBeVisible();
  await context.setOffline(true);
  await panel.getByRole('button', { name: 'Refresh' }).click();
  await expect(panel.getByText('Showing a saved copy')).toBeVisible();
  await context.setOffline(false);
  await expect(panel.getByText('Showing a saved copy')).toBeHidden();
});

test('recovers after the browser stops the service worker', async ({
  context,
  github,
  open,
}) => {
  const panel = await openBeside(github, open, 'sidepanel');
  await expect(panel.getByRole('heading', { name: 'demo' })).toBeVisible();

  const cdp = await context.newCDPSession(panel);
  await cdp.send('ServiceWorker.enable');
  await cdp.send('ServiceWorker.stopAllWorkers');
  const workers = () =>
    panel.evaluate(async () => {
      const found = await chrome.runtime.getContexts({
        contextTypes: ['BACKGROUND'],
      });
      return found.length;
    });
  await expect.poll(workers).toBe(0);

  await github.goto('https://github.com/octo/demo/issues/7');
  await expect(panel.getByRole('heading', { name: 'Title 7' })).toBeVisible();
});

test('clears saved responses and deletes all local data', async ({
  github,
  open,
  worker,
}) => {
  const panel = await openBeside(github, open, 'sidepanel');
  await expect(panel.getByRole('heading', { name: 'demo' })).toBeVisible();
  const settings = await open('options');
  await settings.getByRole('radio', { name: 'Dark' }).check();
  await expect(panel.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(
    settings.getByText('4 GitHub responses are cached'),
  ).toBeVisible();
  await settings
    .getByRole('button', { name: 'Clear cached responses' })
    .click();
  await expect(
    settings.getByText('0 GitHub responses are cached'),
  ).toBeVisible();

  await settings.getByRole('button', { name: 'Delete all local data' }).click();
  await settings
    .getByRole('button', { name: 'Disconnect and delete all data' })
    .click();
  await expect(settings.getByText('All local data was deleted')).toBeVisible();
  expect(
    await worker.evaluate(async () => [
      await chrome.storage.local.get(null),
      await chrome.storage.session.get(null),
    ]),
  ).toEqual([{}, {}]);
});

for (const theme of ['light', 'dark'] as const) {
  test(`every surface is accessible in ${theme}`, async ({ github, open }) => {
    test.setTimeout(60_000);
    const surfaces = [
      await openBeside(github, open, 'sidepanel'),
      await open('popup', { width: 360, height: 560 }),
      await open('options', { width: 900, height: 900 }),
      await open('welcome', { width: 1200, height: 800 }),
    ];
    await github.bringToFront();
    for (const [index, page] of surfaces.entries()) {
      await page.emulateMedia({
        colorScheme: theme,
        // Otherwise colors are measured halfway through a transition.
        reducedMotion: 'reduce',
      });
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      await expectAccessible(page);
      if (index > 0) continue;
      for (const path of ['issues/7', 'pull/8', '../octocat', '../missing']) {
        await github.goto(`https://github.com/octo/demo/${path}`);
        await expect(page.getByText('Loading from GitHub')).toBeHidden();
        await expectAccessible(page);
      }
    }
  });
}

test('fits narrow and wide side panels', async ({ github, open }) => {
  const panel = await openBeside(github, open, 'sidepanel');
  await expect(panel.getByRole('heading', { name: 'demo' })).toBeVisible();
  for (const width of [320, 480, 800]) {
    await panel.setViewportSize({ width, height: 700 });
    const overflow = await panel.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    );
    expect(overflow, `${String(width)}px`).toBeLessThanOrEqual(0);
  }
});
