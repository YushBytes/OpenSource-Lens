import { expect, expectAccessible, openBeside, test } from './fixtures';

const DESKTOP = { width: 1280, height: 900 };

test('researches a repository with a source for every statement', async ({
  open,
}) => {
  const page = await open('dashboard', DESKTOP, '/repo?name=octo/demo');
  await expect(page.getByRole('heading', { name: 'demo' })).toBeVisible();

  const words = page.locator('section', { hasText: 'In its own words' });
  await expect(words).toContainText('turns notes into slides');
  await expect(words).not.toContainText('hidden comment');
  await expect(words.getByRole('link', { name: 'line 5' })).toHaveAttribute(
    'href',
    'https://github.com/octo/demo/blob/main/README.md?plain=1#L5',
  );
  // Section titles link to the file, whatever address the README put in them.
  await expect(page.locator('a[href^="javascript"]')).toHaveCount(0);
  expect(await page.evaluate(() => 'hacked' in window)).toBe(false);

  const before = page.locator('section', { hasText: 'Before you contribute' });
  await expect(before).toContainText('Every change needs tests that pass.');
  await expect(before).toContainText('Talking to maintainers first');
  await expect(
    before.getByRole('link', { name: 'Read: Automated checks on GitHub' }),
  ).toHaveAttribute('href', /\.github\/workflows$/);

  await expect(
    page.getByRole('img', { name: /commits in 52 weeks/ }),
  ).toBeVisible();
  await expect(page.getByRole('link', { name: 'Second' })).toBeVisible();
  await expect(page.getByText('2 of the 3 closed pull requests')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Title 11' })).toBeVisible();
  await expectAccessible(page);

  await page.emulateMedia({ colorScheme: 'dark' });
  await expectAccessible(page);
  await page.setViewportSize({ width: 360, height: 760 });
  await expectAccessible(page);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});

test('says what an empty, archived repository does not have', async ({
  open,
}) => {
  const page = await open('dashboard', DESKTOP, '/repo?name=octo/bare');
  await expect(page.getByText('This repository is empty')).toBeVisible();
  await expect(page.getByText('Archived: read only')).toBeVisible();
});

test('follows a rename, and says when nothing public exists', async ({
  open,
}) => {
  const page = await open('dashboard', DESKTOP, '/repo?name=octo/old-name');
  await expect(page.getByText('octo/old-name has moved')).toBeVisible();
  await expect(page.getByText('turns notes into slides')).toBeVisible();

  await page.goto(page.url().replace('old-name', 'missing'));
  await expect(page.getByText('No public data for this page')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);
});

test('shows what is known when the details cannot be loaded', async ({
  open,
}) => {
  const page = await open('dashboard', DESKTOP, '/repo?name=octo/partial');
  await expect(page.getByRole('heading', { name: 'partial' })).toBeVisible();
  await expect(page.getByText('Unavailable').first()).toBeVisible();
  await expect(page.getByText('Not found')).toHaveCount(0);
});

test('is reached by name, from lists and from the side panel', async ({
  open,
  github,
  context,
}) => {
  const page = await open('dashboard', DESKTOP, '/repo');
  await page.getByRole('textbox', { name: 'Repository' }).fill('not a repo');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('alert')).toHaveText(/Write it like/);
  await page
    .getByRole('textbox', { name: 'Repository' })
    .fill('https://github.com/octo/demo/issues/4');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'demo' })).toBeVisible();

  await page.goto(page.url().replace(/#.*/, '#/search?q=editor'));
  await page
    .getByRole('link', { name: 'Research octo/found-1', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'found-1', exact: true }),
  ).toBeVisible();
  await page.goBack();
  await expect(page.getByText('45 repositories')).toBeVisible();

  const panel = await openBeside(github, open, 'sidepanel');
  const opened = context.waitForEvent('page');
  await panel.getByRole('link', { name: 'Research', exact: true }).click();
  await expect((await opened).getByText('In its own words')).toBeVisible();
});
