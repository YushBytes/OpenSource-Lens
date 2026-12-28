import { expect, expectAccessible, openBeside, signIn, test } from './fixtures';

const DESKTOP = { width: 1280, height: 900 };
const review = (name = 'octo/demo') => `/review?name=${name}&number=30`;

test('shows what a pull request changes, without judging it', async ({
  open,
}) => {
  const page = await open('dashboard', DESKTOP, '/review');
  const input = page.getByRole('textbox', { name: 'Pull request' });
  await input.fill('octo/demo');
  await page.getByRole('button', { name: 'Review' }).click();
  await expect(page.getByRole('alert')).toBeVisible();
  await input.fill('https://github.com/octo/demo/pull/30/files');
  await page.keyboard.press('Enter');

  await expect(page.getByRole('heading', { name: 'Title 30' })).toBeVisible();
  await expect(page.getByText('Draft pull request')).toBeVisible();
  await expect(page.getByText('1 did not pass, 1 passed')).toBeVisible();
  await expect(
    page.getByText('hubot approved, on an earlier commit'),
  ).toBeVisible();
  await expect(page.getByRole('link', { name: '#11' })).toBeVisible();
  await expect(page.getByText('Nothing here judges the change')).toBeVisible();

  await page.getByText('src/run.ts').click();
  const diff = page.getByRole('region', { name: 'Changes in src/run.ts' });
  await expect(diff).toContainText('<script>window.hacked = true</script>');
  await page.getByText('logo.png').click();
  await expect(page.getByText('It may be binary or empty')).toBeVisible();
  await page.getByText('package-lock.json', { exact: true }).click();
  await expect(page.getByText('too large to show here')).toBeVisible();
  await page
    .locator('details[open]', { hasText: 'src/run.ts' })
    .getByRole('button', { name: 'Add to my notes' })
    .click();
  await expect(page.getByRole('textbox', { name: 'Your notes' })).toHaveValue(
    /src\/run\.ts: $/,
  );
  await expectAccessible(page);
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.waitForTimeout(400);
  await expectAccessible(page);
  expect(await page.evaluate('window.hacked')).toBeUndefined();
});

test('discloses what a huge change leaves out', async ({ open }) => {
  const page = await open('dashboard', DESKTOP, review('octo/huge'));
  await expect(page.getByText('600 more files are not loaded')).toBeVisible();
  await expect(
    page.getByText('Only 300 files of 900 were looked at').first(),
  ).toBeVisible();
  // GitHub refused the checks, so nothing is claimed about them.
  await expect(page.getByText('See the checks on GitHub')).toBeVisible();
  await page.getByText('src/part-1-0.ts').click();
  await expect(page.getByText('Only the first part is shown')).toBeVisible();
});

test('points AI remarks at the lines of the change', async ({
  context,
  open,
}) => {
  const options = await open('options');
  await signIn(context, options, 'Authorize as reviewer');
  await expect(options.getByText('Connected as reviewer')).toBeVisible();
  const page = await open('dashboard', DESKTOP, review());
  await page.getByText('List what is sent').click();
  await expect(page.getByText('3 changed files are left out')).toBeVisible();
  await page.getByRole('button', { name: 'Send to Anthropic' }).click();
  await expect(page.getByText('Worth checking, not confirmed')).toBeVisible();
  // A concern that points at no line is not shown.
  await expect(page.getByText('It may be unsafe')).toBeHidden();
  await expect(page.getByText('1 part was removed')).toBeVisible();
  await page.getByRole('button', { name: 'src/run.ts, old line 11' }).click();
  await expect(page.locator('mark')).toHaveText('  return a;');
  await expect(page.locator('mark')).toBeInViewport();
  await page.getByRole('button', { name: 'Use as my notes' }).click();
  await expect(page.getByRole('textbox', { name: 'Your notes' })).toHaveValue(
    'Ask about the callers.',
  );
  await expectAccessible(page);
});

test('the side panel leads to the review', async ({ github, open }) => {
  await github.goto('https://github.com/octo/demo/pull/30');
  const panel = await openBeside(github, open, 'sidepanel');
  await expect(
    panel.getByRole('link', { name: 'Review this change' }),
  ).toHaveAttribute('href', /#\/review\?name=octo%2Fdemo&number=30$/);
});
