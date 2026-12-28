import { beforeEach, expect, it } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import {
  countElsewhere,
  EMPTY_PROFILE,
  importGuest,
  LIBRARY_KEY,
  markIssue,
  removeMilestone,
  saveMilestone,
  MAX_SAVED,
  readLibrary,
  removeRepository,
  saveProfile,
  saveRepository,
} from './library';
import { makeIssue, makeRepository } from './testing';

const ids = async (account: string) =>
  (await readLibrary(account)).saved.map((s) => s.repository.id);

beforeEach(() => {
  fakeBrowser.reset();
});

it('keeps every repository when many are saved at once', async () => {
  const saves = Array.from({ length: 20 }, (_, id) =>
    saveRepository('guest', makeRepository(id), id),
  );
  await Promise.all(saves);
  expect(await ids('guest')).toEqual(
    Array.from({ length: 20 }, (_, i) => 19 - i),
  );
});

it('updates instead of duplicating, even after a rename', async () => {
  await saveRepository('guest', makeRepository(1), 1);
  await saveRepository(
    'guest',
    makeRepository(1, { full_name: 'octo/renamed' }),
    2,
  );
  const { saved } = await readLibrary('guest');
  expect(saved.map((s) => s.repository.full_name)).toEqual(['octo/renamed']);
});

it('keeps accounts apart', async () => {
  await saveRepository('guest', makeRepository(1));
  await saveRepository('user-1', makeRepository(2));
  await saveProfile('user-1', { ...EMPTY_PROFILE, languages: ['Go'] });
  expect(await ids('guest')).toEqual([1]);
  expect((await readLibrary('guest')).profile).toBeNull();
  expect(await ids('user-2')).toEqual([]);
  expect(await countElsewhere('guest')).toEqual({ guest: 0, accounts: 1 });
  expect(await countElsewhere('user-1')).toEqual({ guest: 1, accounts: 0 });
});

it('leaves nothing on disk once everything is removed', async () => {
  await saveRepository('guest', makeRepository(1));
  await saveProfile('guest', EMPTY_PROFILE);
  await removeRepository('guest', 1);
  await saveProfile('guest', null);
  expect(await fakeBrowser.storage.local.get(null)).toEqual({});
});

it('refuses to grow past its limit, and still works afterwards', async () => {
  const saved = Array.from({ length: MAX_SAVED }, (_, id) => ({
    repository: makeRepository(id),
    savedAt: id,
  }));
  const key = `${LIBRARY_KEY}guest`;
  await fakeBrowser.storage.local.set({ [key]: { saved, profile: null } });
  await expect(
    saveRepository('guest', makeRepository(MAX_SAVED)),
  ).rejects.toMatchObject({ code: 'library_full' });
  await removeRepository('guest', 0);
  await saveRepository('guest', makeRepository(MAX_SAVED));
  expect(await ids('guest')).toHaveLength(MAX_SAVED);
});

it('skips a damaged entry and keeps the rest', async () => {
  await saveRepository('guest', makeRepository(1));
  const key = `${LIBRARY_KEY}guest`;
  const stored = (await fakeBrowser.storage.local.get(key))[key] as {
    saved: unknown[];
  };
  await fakeBrowser.storage.local.set({
    [key]: { saved: [{ bad: true }, ...stored.saved], profile: 'bad' },
  });
  expect(await readLibrary('guest')).toMatchObject({
    saved: [{ repository: { id: 1 } }],
    profile: null,
  });
});

it('copies guest data without replacing the account’s own', async () => {
  await saveRepository('guest', makeRepository(1), 1);
  await saveRepository('guest', makeRepository(2, { language: 'Go' }), 2);
  await saveProfile('guest', { ...EMPTY_PROFILE, languages: ['Go'] });
  await saveRepository('user-1', makeRepository(2, { language: 'Rust' }), 3);
  await importGuest('user-1');
  const { saved, profile } = await readLibrary('user-1');
  expect(saved.map((s) => s.repository.language)).toEqual(['Rust', null]);
  expect(profile?.languages).toEqual(['Go']);
  expect(await ids('guest')).toEqual([2, 1]);
});

it('keeps, hides and forgets issues, and copies them from the guest', async () => {
  const entry = (id: number) => ({
    issue: makeIssue(id),
    repository: 'octo/repo-1',
  });
  const marks = async (account: string) =>
    (await readLibrary(account)).issues.map((i) => [i.issue.id, i.mark]);
  await markIssue('guest', entry(1), 'saved');
  await markIssue('guest', entry(2), 'ignored');
  await markIssue('guest', entry(1), 'ignored');
  expect(await marks('guest')).toEqual([
    [1, 'ignored'],
    [2, 'ignored'],
  ]);
  await markIssue('user-1', entry(2), 'saved');
  await importGuest('user-1');
  expect(await marks('user-1')).toEqual([
    [2, 'saved'],
    [1, 'ignored'],
  ]);
  await markIssue('guest', entry(1), null);
  await markIssue('guest', entry(2), null);
  expect(await fakeBrowser.storage.local.get('library:v1:guest')).toEqual({});
});

it('keeps goals per account, up to a limit', async () => {
  const goal = (n: number) => ({
    id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
    login: 'octocat',
    kind: 'merged' as const,
    target: 3,
    since: '2026-12-01',
  });
  for (let n = 1; n <= 20; n++) await saveMilestone('user-1', goal(n));
  await expect(saveMilestone('user-1', goal(21))).rejects.toMatchObject({
    code: 'library_full',
  });
  expect((await readLibrary('user-2')).milestones).toEqual([]);
  await removeMilestone('user-1', goal(1).id);
  expect((await readLibrary('user-1')).milestones).toHaveLength(19);
  for (let n = 2; n <= 20; n++) await removeMilestone('user-1', goal(n).id);
  expect(await fakeBrowser.storage.local.get('library:v1:user-1')).toEqual({});
});
