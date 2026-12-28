import { expect, expectAccessible, signIn, test } from './fixtures';

const DESKTOP = { width: 1280, height: 900 };
const plan = (name = 'octo/demo') => `/plan?name=${name}&number=11`;

test('plans an issue without an account or AI', async ({ open }) => {
  const page = await open('dashboard', DESKTOP, plan());
  await expect(page.getByRole('heading', { name: 'Title 11' })).toBeVisible();
  await expect(
    page.getByText('Connect GitHub to have an AI explain this issue'),
  ).toBeVisible();
  const draft = page.getByRole('textbox', { name: 'Your plan' });
  await expect(draft).toHaveValue(/Read CONTRIBUTING\.md/);
  await page.getByText('3. CONTRIBUTING.md').click();
  await expect(
    page.getByText('Every change needs tests that pass').first(),
  ).toBeVisible();
  await expectAccessible(page);
});

test('asks before sending, checks the answer and keeps it only on request', async ({
  context,
  open,
}) => {
  const options = await open('options');
  await signIn(context, options, 'Authorize as octocat');
  await expect(options.getByText('Connected as octocat')).toBeVisible();
  const page = await open('dashboard', DESKTOP, plan());
  const ai = page.locator('section', {
    has: page.getByRole('heading', { name: 'AI explanation' }),
  });
  await expect(ai).toContainText('Anthropic (test-model)');
  await expect(ai).toContainText('public sources on this page');
  await expectAccessible(page);

  await ai.getByRole('button', { name: 'Send to Anthropic' }).click();
  await expect(ai).toContainText('Running the tests crashes.');
  await expect(ai).toContainText('It may be a small fix. (not from a source)');
  // Nothing that the sources do not support, and no markup.
  await expect(ai).toContainText('Look at [link removed] first.');
  await expect(ai).toContainText('3 parts were removed');
  await expect(ai).not.toContainText('invented');
  await expect(ai).not.toContainText('curl');
  await expect(ai).toContainText('<img src=x onerror=alert(1)>');

  await ai
    .getByRole('button', { name: /^Issue 11/ })
    .first()
    .click();
  await expect(page.locator('mark').first()).toHaveText('npm test');
  await expect(page.locator('mark').first()).toBeInViewport();
  await ai.getByRole('button', { name: 'Use as my plan' }).click();
  await expect(page.getByRole('textbox', { name: 'Your plan' })).toHaveValue(
    'Fix the crash, then add a test.',
  );
  await expectAccessible(page);

  await ai.getByRole('button', { name: 'Keep for 30 days' }).click();
  await expect(
    ai.getByRole('button', { name: 'Delete the kept copy' }),
  ).toBeVisible();
  await page.reload();
  await expect(ai).toContainText('You kept this answer');
  await ai.getByRole('button', { name: 'Delete the kept copy' }).click();
  await expect(
    ai.getByRole('button', { name: 'Send to Anthropic' }),
  ).toBeVisible();
});

test('can be cancelled, and explains a refusal', async ({ context, open }) => {
  const options = await open('options');
  await signIn(context, options, 'Authorize as octocat');
  await expect(options.getByText('Connected as octocat')).toBeVisible();
  const page = await open('dashboard', DESKTOP, plan('octo/waits'));
  const send = page.getByRole('button', { name: 'Send to Anthropic' });
  await send.click();
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(send).toBeVisible();

  await page.goto(page.url().replace(/#.*/, `#${plan('octo/refuses')}`));
  // The service frees the account when it notices that the first request was given up.
  await expect(async () => {
    await send.click();
    await expect(page.getByText('The AI declined to answer')).toBeVisible({
      timeout: 2000,
    });
  }).toPass();
  await expect(page.getByRole('textbox', { name: 'Your plan' })).toBeVisible();
});
