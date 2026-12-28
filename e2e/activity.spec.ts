import { readFile } from 'node:fs/promises';
import { expect, expectAccessible, signIn, test } from './fixtures';

const DESKTOP = { width: 1280, height: 900 };

test('shows public contributions, their limits and a way to each source', async ({
  open,
}) => {
  const page = await open('dashboard', DESKTOP, '/activity');
  await page
    .getByRole('textbox', { name: 'GitHub username' })
    .fill('not valid');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('alert')).toBeVisible();
  await page.getByRole('textbox', { name: 'GitHub username' }).fill('@octocat');
  await page.keyboard.press('Enter');
  const report = page.getByRole('region', { name: 'Contributions' });
  const figure = (name: string) =>
    report
      .locator('dl > div')
      .filter({ has: page.getByText(name, { exact: true }) })
      .locator('dd');
  await expect(figure('Pull requests opened')).toHaveText('130');
  await expect(figure('Merged')).toHaveText('65');
  await expect(figure('Pull requests reviewed')).toContainText('0');
  await expect(figure('Other people’s projects')).toHaveText('1');
  await expect(report).toContainText('this is not a lifetime total');

  // Text from GitHub stays text.
  await expect(
    report.getByRole('link', { name: '=1+1 <b>newest</b>' }),
  ).toHaveAttribute('href', /^https:\/\/github\.com\/octocat\/notes\/pull\//);

  await report.getByText('Issues', { exact: true }).click();
  await expect(report.getByRole('status')).toContainText('1 in all');
  await report.getByText('All', { exact: true }).click();
  await report.getByRole('button', { name: /^octocat\/notes/ }).click();
  await expect(report.getByRole('status')).toContainText('13 in octocat/notes');
  await expectAccessible(page);

  const saved = page.waitForEvent('download');
  await page.getByRole('button', { name: 'CSV table' }).click();
  const file = await saved;
  expect(file.suggestedFilename()).toBe('octocat-12m.csv');
  const text = await readFile(await file.path(), 'utf8');
  expect(text.split('\r\n')).toHaveLength(132);
  expect(text).toContain(`"'=1+1 <b>newest</b>"`);
});

test('keeps goals through a reload and counts progress', async ({ open }) => {
  const page = await open('dashboard', DESKTOP, '/activity?login=octocat');
  await page.getByRole('button', { name: 'Set a goal' }).click();
  await page.getByLabel('Target').fill('200');
  await page.getByLabel('Opened since').fill('2026-06-01');
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Set goal' }).click();
  await expect(page.getByText('65 of 200')).toBeVisible();
  await page.reload();
  await expect(page.getByText('65 of 200')).toBeVisible();
  // A shorter period does not reach back to the start, so it must not show a number.
  await page.getByRole('combobox', { name: 'Period' }).selectOption('30d');
  await expect(page.getByText('Progress unavailable')).toBeVisible();
  await page.getByRole('button', { name: /^Remove goal/ }).click();
  await expect(page.getByRole('button', { name: 'Set a goal' })).toBeVisible();
});

test('handles accounts without work and without existence', async ({
  open,
}) => {
  const page = await open(
    'dashboard',
    { width: 360, height: 760 },
    '/activity?login=hubot',
  );
  await expect(
    page.getByText('No public contributions in this period'),
  ).toBeVisible();
  await page.getByRole('textbox', { name: 'GitHub username' }).fill('octocat');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Timeline' })).toBeVisible();
  await page.emulateMedia({ colorScheme: 'dark' });
  await expectAccessible(page);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});

test('shows a connected person their own work only when asked', async ({
  open,
  context,
}) => {
  const page = await open('options');
  await signIn(context, page, 'octocat');
  await page.goto(
    page.url().replace(/options\.html.*/, 'dashboard.html#/activity'),
  );
  await expect(page.getByText('Whose contributions?')).toBeVisible();
  await page.getByRole('button', { name: 'Show mine, octocat' }).click();
  await expect(page.getByRole('heading', { name: 'Timeline' })).toBeVisible();
});
