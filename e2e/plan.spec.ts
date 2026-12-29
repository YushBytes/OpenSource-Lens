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

test('leads a guest to the first local steps, with sources and open questions', async ({
  open,
}) => {
  const page = await open(
    'dashboard',
    DESKTOP,
    '/plan?name=octo/grain&number=2',
  );
  const part = (name: string) =>
    page.locator('section', {
      has: page.getByRole('heading', { name, exact: true, level: 2 }),
    });
  const start = part('Start here');
  await expect(start.getByRole('heading', { level: 3 })).toHaveText([
    'See who is on it',
    'Set up the project',
    'Run the tests before you change anything',
    'Try a small example',
    'Find the code and its tests',
  ]);
  await expect(start).toContainText('1 person may have offered');
  await expect(start.locator('code')).toHaveText([
    'git clone https://github.com/octo/grain.git',
    'cd grain',
    'pip install -e .',
    'python -m pytest',
    'python -m unittest discover -s tests',
    'grain-size stats --phi5 0.8 --phi50 2.0 --phi95 3.4',
  ]);
  await expect(
    start.getByRole('link', { name: 'README.md, line 18' }),
  ).toHaveAttribute(
    'href',
    'https://github.com/octo/grain/blob/main/README.md?plain=1#L18',
  );
  await expect(
    start.getByRole('link', { name: 'src/grain/cli.py' }),
  ).toBeVisible();
  await expect(
    start.getByRole('link', { name: 'tests/test_core.py' }),
  ).toBeVisible();

  const request = part('What the issue asks for');
  await expect(request).toContainText('Acceptance criteria, as written');
  await expect(request).toContainText('no new required dependency');
  await request.getByRole('button', { name: 'line 3' }).first().click();
  await expect(page.locator('mark').first()).toContainText('Acceptance:');
  await expect(page.locator('mark').first()).toBeInViewport();

  const questions = part('Questions for the maintainer');
  await expect(questions).toContainText('Should the curve connect');
  await expect(questions).toContainText(
    'Which input should the plot be made from?',
  );
  // Signing in is offered after everything that works without it.
  const top = async (name: string) => (await part(name).boundingBox())?.y ?? 0;
  expect(await top('AI explanation')).toBeGreaterThan(await top('Your plan'));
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

test('asks before sending, checks the answer and keeps it only on request', async ({
  context,
  open,
}) => {
  const options = await open('options');
  await signIn(context, options, 'Authorize as planner');
  await expect(options.getByText('Connected as planner')).toBeVisible();
  const page = await open('dashboard', DESKTOP, plan());
  // The sign-in service passes the list of files on, too.
  await expect(
    page.getByRole('link', { name: 'src/run.test.ts' }),
  ).toBeVisible();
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
  await signIn(context, options, 'Authorize as waiter');
  await expect(options.getByText('Connected as waiter')).toBeVisible();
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
