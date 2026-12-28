import { expect, openBeside, signIn, test } from './fixtures';

test('signs in, uses the higher limit, and signs out completely', async ({
  context,
  github,
  open,
  worker,
}) => {
  const settings = await open('options');
  await signIn(context, settings, 'Authorize as octocat');
  await expect(settings.getByText('Connected as octocat')).toBeVisible();

  const panel = await openBeside(github, open, 'sidepanel');
  await expect(panel.getByRole('heading', { name: 'demo' })).toBeVisible();
  await expect(panel.getByText(/of 5,000 requests left/)).toBeVisible();

  const stored = () =>
    worker.evaluate(async () => {
      const session = await chrome.storage.session.get(null);
      const local = await chrome.storage.local.get(null);
      return JSON.stringify([session, local]);
    });
  expect(await stored()).toContain('user-1');
  expect(await stored()).not.toContain('ghu_');

  await settings.getByRole('button', { name: 'Disconnect' }).click();
  await expect(settings.getByText('GitHub access was revoked')).toBeVisible();
  await expect(panel.getByText('Guest')).toBeVisible();
  await expect.poll(stored).not.toContain('user-1');
});

test('switching accounts leaves nothing from the first', async ({
  context,
  open,
  worker,
}) => {
  const settings = await open('options');
  await signIn(context, settings, 'Authorize as octocat');
  await expect(settings.getByText('Connected as octocat')).toBeVisible();
  await signIn(context, settings, 'Authorize as hubot', 'Switch account');
  await expect(settings.getByText('Connected as hubot')).toBeVisible();
  const session = await worker.evaluate(() => chrome.storage.session.get(null));
  expect(JSON.stringify(session)).not.toContain('octocat');
});

for (const [choice, message] of [
  ['Cancel', 'Sign-in was not completed'],
  ['Break', 'GitHub sign-in did not work'],
] as const) {
  test(`stays a guest when GitHub sign-in ends with "${choice}"`, async ({
    context,
    open,
  }) => {
    const welcome = await open('welcome');
    await signIn(context, welcome, choice);
    await expect(welcome.getByText(message)).toBeVisible();
    await expect(
      welcome.getByRole('button', { name: 'Connect GitHub' }),
    ).toBeEnabled();
  });
}

test('stays a guest when the sign-in window is closed', async ({
  context,
  open,
}) => {
  const welcome = await open('welcome');
  const opened = context.waitForEvent('page');
  await welcome.getByRole('button', { name: 'Connect GitHub' }).click();
  await (await opened).close();
  await expect(welcome.getByText('Sign-in was not completed')).toBeVisible();
});

test('offers to reconnect after the session expires', async ({
  context,
  open,
  worker,
}) => {
  const settings = await open('options');
  await signIn(context, settings, 'Authorize as octocat');
  await expect(settings.getByText('Connected as octocat')).toBeVisible();
  await worker.evaluate(async () => {
    const { session } = await chrome.storage.session.get('session');
    await chrome.storage.session.set({
      session: { ...(session as object), expires_at: '2020-01-01T00:00:00Z' },
    });
  });
  await expect(
    settings.getByText('The session for octocat has ended'),
  ).toBeVisible();
  await signIn(context, settings, 'Authorize as octocat', 'Reconnect GitHub');
  await expect(settings.getByText('Connected as octocat')).toBeVisible();
});

test('ends the session when access is revoked on GitHub', async ({
  context,
  github,
  open,
}) => {
  const settings = await open('options');
  await signIn(context, settings, 'Authorize as octocat');
  await expect(settings.getByText('Connected as octocat')).toBeVisible();
  const panel = await openBeside(github, open, 'sidepanel');
  await github.goto('https://github.com/octo/revoked');
  await expect(panel.getByText("octocat's session ended")).toBeVisible();
  // The same page then loads as a guest.
  await expect(panel.getByRole('heading', { name: 'revoked' })).toBeVisible();
});
