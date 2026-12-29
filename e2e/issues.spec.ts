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
  await expect(results).toContainText('Project label “good first issue”');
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
  await expect(page.getByText('No assignee on GitHub')).toBeVisible();
  await expect(
    page.getByText('hubot may have offered to work on it'),
  ).toBeVisible();
  await expect(page.getByText('“Can I work on this?”')).toBeVisible();
  await expect(page.getByText('A mention does not show')).toBeVisible();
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

const asked = async (path: string) =>
  Number(await (await fetch(`http://127.0.0.1:8766/asked/${path}`)).text());

test('checks who is on an issue only when asked, and never calls a failure free', async ({
  open,
}) => {
  const page = await open('dashboard', DESKTOP, '/issues?scope=all&q=cards');
  const results = page.getByRole('region', { name: 'Results' });
  const card = (number: number) =>
    results.getByRole('article').filter({ hasText: `Title ${String(number)}` });
  await expect(results.getByRole('article')).toHaveCount(3);
  // The issue without comments comes first, and says why.
  await expect(results.getByRole('article').first()).toContainText('Title 43');
  await expect(card(43)).toContainText('No comments yet');
  await expect(results.getByText('are not checked yet')).toHaveCount(3);
  for (const number of [41, 42, 43])
    expect(
      await asked(`repos/octo/cards/issues/${String(number)}/timeline`),
    ).toBe(0);

  // By keyboard: the offer is quoted and linked, and the control keeps the focus.
  const check = card(41).getByRole('button', { name: /Check activity/ });
  await check.focus();
  await page.keyboard.press('Enter');
  await expect(card(41)).toContainText('hubot may have offered to work on it');
  await expect(card(41)).toContainText('“Can I grab this?”');
  await expect(
    card(41).getByRole('link', { name: 'Read the comment' }),
  ).toHaveAttribute('href', /#hubot$/);
  await expect(
    card(41).getByRole('button', { name: /Check again/ }),
  ).toBeFocused();
  expect(await asked('repos/octo/cards/issues/41/timeline')).toBe(1);

  await card(42)
    .getByRole('button', { name: /Check activity/ })
    .click();
  await expect(card(42)).toContainText('Could not check');
  await expect(card(42)).not.toContainText('No offer');

  await card(43)
    .getByRole('button', { name: /Check activity/ })
    .click();
  await expect(card(43)).toContainText('Checking comments');
  await card(43)
    .getByRole('button', { name: /Cancel/ })
    .click();
  await expect(card(43)).toContainText('are not checked yet');
  await expectAccessible(page);

  // The saved evidence is there after a new visit, without another request.
  await page.reload();
  await expect(card(41)).toContainText('“Can I grab this?”');
  expect(await asked('repos/octo/cards/issues/41/timeline')).toBe(1);

  await page.emulateMedia({ colorScheme: 'dark' });
  await page.setViewportSize({ width: 360, height: 760 });
  await expectAccessible(page);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});

test('says which filters are active when the scope changes', async ({
  open,
}) => {
  const page = await open(
    'dashboard',
    DESKTOP,
    '/issues?scope=repo&repo=octo/demo&language=Python&label=good+first+issue&label=help+wanted',
  );
  const results = page.getByRole('region', { name: 'Results' });
  // One repository is searched whole, so the language of a wider search does not hide anything.
  await expect(results.getByRole('article')).toHaveCount(2);
  await expect(results).toContainText(
    'open issues · in octo/demo · labeled “good first issue” or “help wanted” · assigned or not',
  );
  await page.getByText('All of GitHub').click();
  // Until the answer arrives, the old list must not look like the new one.
  await expect(results.getByRole('status').first()).toContainText(
    'the list below is from the filters before',
  );
  await expect(results.getByRole('article')).toHaveCount(1);
  await expect(results).toContainText('Title 31');
  await expect(results).toContainText('mainly in Python');
  await page.getByRole('button', { name: 'Clear' }).click();
  await expect(results).toContainText('any label · any language');
});
