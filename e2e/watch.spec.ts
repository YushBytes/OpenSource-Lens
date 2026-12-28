import { expect, expectAccessible, signIn, test } from './fixtures';

const DESKTOP = { width: 1280, height: 900 };

test('watches nothing until asked, then shows what changed', async ({
  open,
  worker,
}) => {
  const page = await open('dashboard', DESKTOP, '/inbox');
  await expect(page.getByText('Nothing is watched yet')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Check now' })).toBeDisabled();
  await expectAccessible(page);

  await page.goto(
    page.url().replace(/#.*/, '#/issue?name=octo%2Fmoving&number=11'),
  );
  await page.getByRole('button', { name: 'Watch', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Watching' })).toBeVisible();
  // The first look is only remembered.
  await page.getByRole('link', { name: 'Inbox', exact: true }).click();
  await expect(page.getByText('No changes yet')).toBeVisible();
  await expect(page.getByText(/^Checked/)).toBeVisible();

  await page.getByRole('button', { name: 'Check now' }).click();
  const change = page.getByRole('link', { name: '1 new comment' });
  await expect(change).toHaveAttribute(
    'href',
    'https://github.com/octo/moving/issues/11',
  );
  await expect(
    page.getByRole('link', { name: 'Inbox, 1 unread' }),
  ).toBeVisible();
  await expectAccessible(page);
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.waitForTimeout(400);
  await expectAccessible(page);

  await page.getByRole('button', { name: 'Mark as read' }).click();
  await expect(page.getByText('Nothing unread')).toBeHidden();
  await page.getByText('Unread (0)').click();
  await expect(page.getByText('Nothing unread')).toBeVisible();

  // A timer exists only after someone chose one, and survives a reload.
  const timers = () =>
    worker.evaluate(async () => (await chrome.alarms.getAll()).length);
  expect(await timers()).toBe(0);
  const often = page.getByRole('combobox', { name: 'Look for changes' });
  await often.selectOption('day');
  await expect.poll(timers).toBe(1);
  await page.reload();
  await expect(often).toHaveValue('day');
  await page.getByRole('button', { name: /^Mute octo/ }).click();
  await expect.poll(timers).toBe(0);
  await page.getByRole('button', { name: /^Unmute octo/ }).click();
  await expect.poll(timers).toBe(1);

  await page
    .getByRole('button', { name: 'Turn off watching and delete its data' })
    .click();
  await page.getByRole('button', { name: 'Turn off and delete' }).click();
  await expect(page.getByText('Nothing is watched yet')).toBeVisible();
  await expect.poll(timers).toBe(0);
});

test('remembers the first state even when the page is left at once', async ({
  open,
}) => {
  const page = await open(
    'dashboard',
    DESKTOP,
    '/issue?name=octo%2Fmoving&number=12',
  );
  await page.getByRole('button', { name: 'Watch', exact: true }).click();
  await page.waitForTimeout(250);
  const inbox = page.url().replace(/#.*/, '#/inbox');
  await page.goto('about:blank');
  await page.waitForTimeout(1500);
  await page.goto(inbox);
  await expect(page.getByText(/^Checked/)).toBeVisible();
});

test('opens a long inbox in parts', async ({ open, worker }) => {
  await worker.evaluate(async () => {
    const events = Array.from({ length: 120 }, (_, i) => ({
      id: String(i),
      key: 'issue:octo/demo#11',
      name: 'octo/demo #11',
      title: 'A crash',
      text: `Change ${String(i)}`,
      url: 'https://github.com/octo/demo/issues/11',
      at: null,
      foundAt: Date.now(),
      read: false,
      notified: true,
    }));
    const state = { items: [], events, settings: null };
    await chrome.storage.local.set({
      'watch:v1:guest': { ...state, failures: 0, pausedUntil: 0 },
    });
  });
  const page = await open('dashboard', DESKTOP, '/inbox');
  const changes = page.getByRole('link', { name: /^Change \d/ });
  await expect(changes).toHaveCount(50);
  await page.getByRole('button', { name: 'Show 50 more' }).click();
  await page.getByRole('button', { name: 'Show 20 more' }).click();
  await expect(changes).toHaveCount(120);
});

test('works without browser notifications when they are refused', async ({
  open,
}) => {
  const page = await open('dashboard', { width: 360, height: 760 }, '/inbox');
  await page
    .getByRole('combobox', { name: 'Look for changes' })
    .selectOption('hours');
  // The browser's own question cannot be answered by a test, so this stands in for a refusal.
  await page.evaluate(() => {
    chrome.permissions.request = () => Promise.resolve(false);
  });
  await page.getByText('Tell me with a browser notification').click();
  await expect(
    page.getByText('The browser did not allow notifications'),
  ).toBeVisible();
  await expect(page.getByText('Quiet hours')).toBeHidden();
  await expectAccessible(page);
  expect(
    await page.evaluate('document.documentElement.scrollWidth > innerWidth'),
  ).toBe(false);
});

test('keeps the lists of a guest and an account apart', async ({
  context,
  open,
}) => {
  const page = await open(
    'dashboard',
    DESKTOP,
    '/review?name=octo/demo&number=30',
  );
  const watch = page.getByRole('button', { name: 'Watch', exact: true });
  await watch.click();
  await expect(page.getByRole('button', { name: 'Watching' })).toBeVisible();
  const options = await open('options');
  await signIn(context, options, 'Authorize as octocat');
  await expect(options.getByText('Connected as octocat')).toBeVisible();
  await expect(watch).toBeVisible();
  await options.getByRole('button', { name: 'Disconnect' }).click();
  await expect(page.getByRole('button', { name: 'Watching' })).toBeVisible();
});
