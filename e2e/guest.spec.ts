import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { expect, test } from './fixtures';

const GUEST_BUILD = path.resolve('.output/guest/chrome-mv3');

test.use({ build: GUEST_BUILD });

test('the guest build offers no sign-in and can reach only GitHub', async ({
  context,
  worker,
}) => {
  const manifest = await readFile(
    path.join(GUEST_BUILD, 'manifest.json'),
    'utf8',
  );
  expect(manifest).not.toMatch(/identity|"key"|localhost/);
  expect(manifest).toContain('connect-src https://api.github.com;');

  const page = await context.newPage();
  const open = (file: string) => page.goto(new URL(file, worker.url()).href);
  await open('/welcome.html');
  await expect(page.getByText('No account needed.')).toBeVisible();
  await expect(page.getByRole('button')).toHaveCount(0);
  await open('/options.html');
  await expect(page.getByText('This version needs no account.')).toBeVisible();
  await expect(page.getByText(/Connect|session|AI answers/)).toHaveCount(0);
  await page.getByRole('button', { name: 'Delete all local data' }).click();
  await page.getByRole('button', { name: 'Delete all data' }).click();
  await expect(page.getByText('All local data was deleted')).toBeVisible();
});
