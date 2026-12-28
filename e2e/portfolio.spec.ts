import { readFile } from 'node:fs/promises';
import { expect, expectAccessible, signIn, test } from './fixtures';

const DESKTOP = { width: 1280, height: 900 };
const PATH = '/portfolio?login=octocat&period=12m';

test('turns contributions into a text that the person controls', async ({
  open,
}) => {
  const page = await open('dashboard', DESKTOP, '/activity?login=octocat');
  await page.getByRole('link', { name: 'Write a portfolio' }).click();
  const text = page.getByRole('textbox', { name: 'Portfolio text' });
  await expect(text).toHaveValue(/130 pull requests opened; 65 merged/);
  await expect(text).toHaveValue(/## Sources and limits/);
  await page.getByText('Numbers', { exact: true }).click();
  await expect(text).not.toHaveValue(/130 pull requests/);
  await expect(page.getByText('It is not a measure of skill')).toBeVisible();
  // AI drafts are only for a connected account, about itself.
  await expect(page.getByText('AI explanation')).toBeHidden();

  await text.fill('My own words');
  await expect(page.getByText('You changed the text')).toBeVisible();
  const saved = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save as a file' }).click();
  const file = await saved;
  expect(file.suggestedFilename()).toBe('octocat-portfolio-12m.md');
  expect(await readFile(await file.path(), 'utf8')).toBe('My own words');
  await page.getByRole('button', { name: 'Undo my changes' }).click();
  await expect(text).toHaveValue(/## Projects/);

  await expectAccessible(page);
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.waitForTimeout(400);
  await expectAccessible(page);
});

test('offers next steps even without contributions', async ({ open }) => {
  const page = await open(
    'dashboard',
    { width: 360, height: 760 },
    '/portfolio?login=hubot&period=30d',
  );
  await expect(page.getByText('Nothing to describe')).toBeVisible();
  await page.getByRole('button', { name: 'Make it a goal' }).click();
  await expect(page.getByText('Set as a goal')).toBeVisible();
  await expectAccessible(page);
  const wide = await page.evaluate(
    'document.documentElement.scrollWidth > innerWidth',
  );
  expect(wide).toBe(false);
});

test('drafts only from the evidence', async ({ context, open }) => {
  const options = await open('options');
  await signIn(context, options, 'Authorize as octocat');
  await expect(options.getByText('Connected as octocat')).toBeVisible();
  const page = await open('dashboard', DESKTOP, PATH);
  await page.getByRole('button', { name: 'Send to Anthropic' }).click();
  await expect(page.getByText('Improved octo/demo')).toBeVisible();
  // Numbers and roles that no source supports are gone.
  await expect(page.getByText('Reached 9000 users')).toBeHidden();
  await expect(page.getByText('2 parts were removed')).toBeVisible();
  await page.getByRole('button', { name: 'Use as introduction' }).click();
  await expect(
    page.getByRole('textbox', { name: 'Portfolio text' }),
  ).toHaveValue(/I contribute to open source\.\n\n## Numbers/);
  await page.getByRole('button', { name: /^Contributions, line/ }).click();
  await expect(page.locator('mark')).toHaveText(/^Merged pull request in/);
  await expectAccessible(page);

  const other = await open('dashboard', DESKTOP, '/portfolio?login=hubot');
  await expect(other.getByText('Nothing to describe')).toBeVisible();
  await expect(other.getByText('AI explanation')).toBeHidden();
});
