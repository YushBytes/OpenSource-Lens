import type { Page } from '@playwright/test';
import { expect, expectAccessible, openBeside, signIn, test } from './fixtures';

const DESKTOP = { width: 1280, height: 860 };
const names = (page: Page) => page.getByRole('heading', { level: 3 });

async function choose(page: Page, ...options: string[]) {
  for (const name of options) {
    await page.getByText(name, { exact: true }).click();
  }
}

test('recommends repositories with reasons, from preferences alone', async ({
  open,
}) => {
  const home = await open('dashboard', DESKTOP);
  const submit = home.getByRole('button', { name: 'Show my matches' });
  await expect(submit).toBeDisabled();
  await choose(home, 'Rust', 'Developer tools');
  await submit.click();
  await expect(home.getByRole('heading', { name: 'For you' })).toBeVisible();
  const first = home.getByRole('article').first();
  await expect(first.getByText('Mainly written in Rust')).toBeVisible();
  await expect(first.getByText('Listed under Developer tools')).toBeVisible();
  const coverage = home.getByLabel('How many recommendations meet');
  await expect(coverage.getByText('Language')).toBeVisible();
  await expect(coverage.getByRole('listitem')).toHaveCount(4);
  await expect(
    home.getByRole('link', { name: 'Find a first issue' }),
  ).toHaveAttribute('href', '#/issues');
  const order = await names(home).allTextContents();

  // Kept on disk, and ranked the same way again.
  await home.reload();
  await expect(home.getByRole('heading', { name: 'For you' })).toBeVisible();
  expect(await names(home).allTextContents()).toEqual(order);

  await home.getByRole('link', { name: 'Preferences' }).click();
  await home.getByRole('button', { name: 'Remove Rust' }).click();
  await home.getByRole('combobox', { name: 'Languages' }).fill('pyth');
  await home.getByRole('option', { name: 'Python', exact: true }).click();
  await home.getByRole('button', { name: 'Save preferences' }).click();
  await expect(
    home.getByText('Mainly written in Python').first(),
  ).toBeVisible();

  await home.getByRole('link', { name: 'Preferences' }).click();
  await home.getByRole('button', { name: 'Delete preferences' }).click();
  await expect(home.getByText('Preferences deleted')).toBeVisible();
  await home.getByRole('link', { name: 'Discover' }).click();
  await expect(submit).toBeVisible();
});

test('searches, filters, sorts and turns pages', async ({ context, open }) => {
  const asked: URLSearchParams[] = [];
  context.on('request', (request) => {
    const url = new URL(request.url());
    if (url.pathname.endsWith('/search/repositories'))
      asked.push(url.searchParams);
  });
  const page = await open('dashboard', DESKTOP, '/search');
  await expect(page.getByText('Search all public repositories')).toBeVisible();

  await page.getByRole('searchbox').fill('editor');
  await page.getByRole('searchbox').press('Enter');
  await expect(page.getByText('45 repositories')).toBeVisible();
  await expect(names(page)).toHaveCount(20);

  await page.getByRole('combobox', { name: 'Languages' }).fill('Rust');
  await page.getByRole('combobox', { name: 'Languages' }).press('Enter');
  await choose(page, 'Good first issues');
  await page.getByRole('checkbox', { name: 'MIT' }).check();
  await page.getByLabel('Minimum stars').fill('50');
  await page.getByLabel('Minimum stars').press('Enter');
  await page.getByLabel('Last push').selectOption('Past month');
  await page.getByLabel('Sort by').selectOption('Most stars');
  await expect
    .poll(() => asked.at(-1)?.get('q'))
    .toMatch(
      /^editor language:Rust license:mit stars:>=50 pushed:>=\S+ good-first-issues:>=1 is:public archived:false$/,
    );
  await expect.poll(() => asked.at(-1)?.get('sort')).toBe('stars');

  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByText('Page 2 of 3')).toBeVisible();
  await expect(names(page).first()).toContainText('found-21');
  await page.goBack();
  await expect(names(page).first()).toContainText('found-1');

  await page.getByRole('button', { name: 'Remove filter: Rust' }).click();
  await expect.poll(() => asked.at(-1)?.get('q')).not.toContain('Rust');

  // The address alone is enough to come back to the same results.
  const before = asked.length;
  await page.reload();
  await expect(page.getByText('45 repositories')).toBeVisible();
  await expect(page.getByLabel('Minimum stars')).toHaveValue('50');
  expect(asked).toHaveLength(before);
});

for (const [word, message] of [
  ['nothing', 'No repositories match'],
  ['toomany', 'Too many searches in a minute'],
  ['refused', 'GitHub cannot run this search'],
  ['slowly', 'GitHub took too long to answer'],
] as const) {
  test(`explains a search for "${word}"`, async ({ open }) => {
    const page = await open('dashboard', DESKTOP, `/search?q=${word}`);
    await expect(page.getByText(message)).toBeVisible({ timeout: 15_000 });
    await expectAccessible(page);
  });
}

test('a used-up search limit does not block GitHub pages', async ({
  github,
  open,
}) => {
  const page = await open('dashboard', DESKTOP, '/search?q=toomany');
  await expect(page.getByText('Too many searches in a minute')).toBeVisible();
  const panel = await openBeside(github, open, 'sidepanel');
  await expect(panel.getByRole('heading', { name: 'demo' })).toBeVisible();
});

test('shows cached results offline and recovers', async ({ context, open }) => {
  const page = await open('dashboard', DESKTOP, '/search?q=editor');
  await expect(page.getByText('45 repositories')).toBeVisible();
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByText('45 repositories')).toBeVisible();
  await page.getByRole('searchbox').fill('other');
  await page.getByRole('searchbox').press('Enter');
  await expect(page.getByText('You are offline')).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByText('45 repositories')).toBeVisible();
});

test('saving stays in step across surfaces, without duplicates', async ({
  github,
  open,
}) => {
  const saved = await open('dashboard', DESKTOP, '/saved');
  await expect(saved.getByText('Nothing saved yet')).toBeVisible();
  const panel = await openBeside(github, open, 'sidepanel');
  await panel.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(panel.getByRole('button', { name: 'Saved' })).toBeVisible();
  await expect(names(saved)).toHaveCount(1);

  const search = await open('dashboard', DESKTOP, '/search?q=editor');
  await github.bringToFront();
  for (const name of ['found-1', 'found-2']) {
    await search
      .getByRole('button', { name: `Save octo/${name}`, exact: true })
      .click();
  }
  await expect(names(saved)).toHaveCount(3);
  await saved.reload();
  await expect(names(saved)).toHaveCount(3);

  await saved.getByLabel('Search saved repositories').fill('demo');
  await expect(names(saved)).toHaveCount(1);
  await saved.getByLabel('Search saved repositories').fill('no such thing');
  await expect(saved.getByText('No saved repository matches')).toBeVisible();
  await saved.getByLabel('Search saved repositories').fill('');
  await saved.getByLabel('Sort by').selectOption('Name');
  await expect(names(saved).first()).toContainText('demo');

  await saved.getByRole('button', { name: 'Save octo/demo' }).click();
  await expect(names(saved)).toHaveCount(2);
  await expect(panel.getByRole('button', { name: 'Saved' })).toBeHidden();
  await saved.getByRole('button', { name: 'Undo' }).click();
  await expect(names(saved)).toHaveCount(3);
  await expect(panel.getByRole('button', { name: 'Saved' })).toBeVisible();
});

test('keeps each account apart and asks before using it', async ({
  context,
  open,
}) => {
  const asked: string[] = [];
  context.on('request', (request) => asked.push(request.url()));
  const page = await open('dashboard', DESKTOP, '/search?q=editor');
  await page.getByRole('button', { name: 'Save octo/found-1' }).first().click();
  await expect(page.getByText('Saved octo/found-1')).toBeVisible();

  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  await signIn(context, page, 'Authorize as octocat');
  await expect(page.getByText('Connected as octocat')).toBeVisible();
  await page.getByRole('link', { name: 'Saved', exact: true }).click();
  await expect(page.getByText('1 repository saved as a guest')).toBeVisible();
  await expect(names(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Copy to this account' }).click();
  await expect(names(page)).toHaveCount(1);

  await page.getByRole('link', { name: 'Preferences' }).click();
  const read = page.getByRole('button', { name: 'Read my public' });
  await expect(read).toBeVisible();
  const own = () => asked.filter((url) => url.includes('users/octocat/repos'));
  expect(own()).toEqual([]);
  await read.click();
  await expect(page.getByText('Added to the form')).toBeVisible();
  expect(own()).toHaveLength(1);
  await expect(
    page.getByRole('button', { name: 'Remove TypeScript' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Save preferences' }).click();
  await expect(page.getByRole('heading', { name: 'For you' })).toBeVisible();

  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  await page.getByRole('button', { name: 'Disconnect' }).click();
  await page.getByRole('link', { name: 'Discover' }).click();
  await expect(
    page.getByRole('button', { name: 'Show my matches' }),
  ).toBeVisible();
});

test('the popup and side panel offer matches and saved repositories', async ({
  github,
  open,
}) => {
  const home = await open('dashboard', DESKTOP);
  await choose(home, 'Rust');
  await home.getByRole('button', { name: 'Show my matches' }).click();
  await expect(home.getByRole('heading', { name: 'For you' })).toBeVisible();
  for (const surface of ['popup', 'sidepanel'] as const) {
    const page = await openBeside(github, open, surface);
    await expect(page.getByRole('heading', { name: 'demo' })).toBeVisible();
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    const [message, footer] = await Promise.all([
      page.getByText(/^Saved \S+\/demo/).boundingBox(),
      page.getByRole('contentinfo').boundingBox(),
    ]);
    if (!message || !footer) throw new Error('Nothing to measure');
    const clear =
      message.y + message.height <= footer.y ||
      message.y >= footer.y + footer.height;
    expect(clear, 'the message must not cover the footer').toBe(true);
    await page.getByRole('button', { name: 'Saved', exact: true }).click();
    await page.getByRole('tab', { name: 'This page' }).press('ArrowRight');
    await expect(page.getByRole('tab', { name: 'For you' })).toBeFocused();
    await expect(
      page.getByText('Mainly written in Rust').first(),
    ).toBeVisible();
    await page.getByRole('tab', { name: 'For you' }).press('ArrowRight');
    await expect(page.getByText('Nothing saved yet')).toBeVisible();
  }
});

for (const theme of ['light', 'dark'] as const) {
  test(`the workspace is accessible in ${theme} and fits any width`, async ({
    github,
    open,
  }) => {
    test.setTimeout(60_000);
    const page = await open('dashboard', DESKTOP);
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
    await expect(
      page.getByRole('button', { name: 'Show my matches' }),
    ).toBeVisible();
    await expectAccessible(page);
    await choose(page, 'Rust', 'Developer tools');
    await page.getByRole('button', { name: 'Show my matches' }).click();
    await expect(page.getByRole('heading', { name: 'For you' })).toBeVisible();
    await page
      .getByRole('button', { name: /^Save octo/ })
      .first()
      .click();
    for (const [link, ready] of [
      ['Issues', 'Results'],
      ['Research', 'Choose a repository'],
      ['Activity', 'Whose contributions?'],
      ['Discover', 'For you'],
      ['Search', 'Filters'],
      ['Saved', 'Your collection'],
      ['Preferences', 'How these are used'],
      ['Settings', 'Browser access'],
    ] as const) {
      await page.getByRole('link', { name: link, exact: true }).click();
      if (link === 'Search') {
        await page.getByRole('searchbox').fill('editor');
        await page.getByRole('searchbox').press('Enter');
        await expect(page.getByText('45 repositories')).toBeVisible();
        await page.getByRole('combobox', { name: 'Topics' }).fill('re');
        await expect(page.getByRole('option').first()).toBeVisible();
      }
      await expect(page.getByRole('heading', { name: ready })).toBeAttached();
      await expectAccessible(page);
      for (const width of [340, 700, 1000, 1700]) {
        await page.setViewportSize({ width, height: 800 });
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        );
        expect(overflow, `${link} at ${String(width)}px`).toBeLessThanOrEqual(
          0,
        );
      }
      await page.setViewportSize(DESKTOP);
    }
    for (const surface of ['popup', 'sidepanel'] as const) {
      const small = await openBeside(github, open, surface);
      await small.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
      for (const tab of ['For you', 'Saved']) {
        await small.getByRole('tab', { name: tab }).click();
        await expect(small.getByRole('article').first()).toBeVisible();
        await expectAccessible(small);
      }
    }
  });
}
