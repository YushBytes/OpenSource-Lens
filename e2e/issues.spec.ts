import { expect, expectAccessible, openBeside, test } from './fixtures';

const DESKTOP = { width: 1280, height: 900 };

test('finds issues, explains each match and hides what is not wanted', async ({
  open,
}) => {
  const page = await open('dashboard', DESKTOP, '/issues');
  const results = page.getByRole('region', { name: 'Results' });
  // Three of the five from one repository, one from another, and no pull request.
  await expect(results.getByRole('article')).toHaveCount(4);
  await expect(results).toContainText('2 more from the same projects');
  await expect(results.getByRole('article').last()).toContainText('found-2');
  await expect(results).toContainText('Labeled “good first issue”');
  await expect(results.getByText('Difficulty not stated')).toHaveCount(1);

  await results.getByRole('button', { name: 'Not for me' }).first().click();
  await expect(results.getByRole('article')).toHaveCount(3);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(results.getByRole('article')).toHaveCount(4);
  await results.getByRole('button', { name: 'Save issue' }).first().click();
  await expect(page.getByText('Issue saved')).toBeVisible();

  const before = await results
    .getByRole('heading', { level: 3 })
    .allInnerTexts();
  await page.reload();
  await expect(results.getByRole('article')).toHaveCount(4);
  expect(
    await results.getByRole('heading', { level: 3 }).allInnerTexts(),
  ).toEqual(before);

  await page.getByRole('link', { name: 'Saved', exact: true }).click();
  await page.getByRole('tab', { name: 'Issues' }).click();
  await expect(page.getByRole('article')).toHaveCount(1);
  await page.getByText('Hidden issues').click();
  await expect(page.getByText('No hidden issues')).toBeVisible();
  await expectAccessible(page);
});

test('keeps filters in the address and handles every scope', async ({
  open,
}) => {
  const page = await open('dashboard', DESKTOP, '/issues');
  const results = page.getByRole('region', { name: 'Results' });
  await page.getByText('One repository').click();
  await expect(page.getByText('Which repository?')).toBeVisible();
  await page.getByRole('textbox', { name: 'Repository' }).fill('octo/demo');
  await page.keyboard.press('Enter');
  await expect(results.getByRole('article')).toHaveCount(2);
  await expect(page).toHaveURL(/scope=repo&repo=octo%2Fdemo/);
  await page.reload();
  await expect(results).toContainText('in 1 repository');

  await page.getByText('Saved repositories').click();
  await expect(
    page.getByText('You have not saved a repository yet'),
  ).toBeVisible();
  await page.getByText('Recommended for me').click();
  await expect(
    page.getByText('No recommended repositories to look in'),
  ).toBeVisible();
  await page.getByText('All of GitHub').click();
  await page
    .getByRole('searchbox', { name: 'Words in the issue' })
    .fill('nothing');
  await page.keyboard.press('Enter');
  await expect(page.getByText('No issue to show')).toBeVisible();
});

test('shows whether an issue is free, without trusting its text', async ({
  open,
}) => {
  const page = await open(
    'dashboard',
    DESKTOP,
    '/issue?name=octo/demo&number=11',
  );
  await expect(page.getByRole('heading', { name: 'Title 11' })).toBeVisible();
  await expect(page.getByText('Nobody is assigned')).toBeVisible();
  await expect(
    page.getByText('hubot may have offered to work on it'),
  ).toBeVisible();
  await expect(
    page.getByRole('link', { name: 'Fix the crash' }),
  ).toHaveAttribute('href', 'https://github.com/octo/demo/pull/30');
  await expect(
    page.getByText('Every change needs tests that pass.'),
  ).toBeVisible();
  // The description is text. Nothing in it loads, runs or gives orders.
  await expect(page.getByText('npm test')).toBeVisible();
  await expect(page.locator('main img')).toHaveCount(0);
  expect(await page.evaluate(() => 'hacked' in window)).toBe(false);
  await expectAccessible(page);
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.setViewportSize({ width: 360, height: 760 });
  await expectAccessible(page);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});

test('leads from an issue on GitHub to its brief', async ({
  github,
  open,
  context,
}) => {
  await github.goto('https://github.com/octo/demo/issues/12');
  const panel = await openBeside(github, open, 'sidepanel');
  const opened = context.waitForEvent('page');
  await panel.getByRole('link', { name: 'Should I take this?' }).click();
  await expect(
    (await opened).getByText('No pull request mentions it'),
  ).toBeVisible();
});
