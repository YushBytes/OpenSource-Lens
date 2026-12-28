import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { browser } from 'wxt/browser';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import type { GitHubAccess } from './github/client';
import {
  askMentor,
  forgetAnswers,
  keepAnswer,
  KEPT_DAYS,
  mentorStatus,
  readKept,
  type MentorReply,
} from './mentor';

const access = {
  account: '1',
  baseUrl: 'https://lens.test/github',
  headers: { Authorization: 'Bearer lens' },
} as unknown as GitHubAccess;
const { signal } = new AbortController();
const source = {
  title: 'README.md',
  url: 'https://github.com/octo/demo/blob/main/README.md',
  lines: true,
  start: 1,
  text: 'Hello',
};
const reply: MentorReply = {
  answer: {
    explanation: [],
    concerns: [],
    bullets: [],
    prerequisites: [],
    requirements: [],
    steps: [],
    files: [],
    commands: [],
    tests: [],
    questions: [],
    plan: 'Do it',
  },
  removed: 0,
  provider: 'Test',
  model: 'test-1',
  input_tokens: 1,
  output_tokens: 1,
};
const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  fakeBrowser.reset();
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('does not ask the service for guests', async () => {
  expect(await mentorStatus({ ...access, account: 'guest' }, signal)).toEqual({
    available: 'guest',
  });
  expect(fetchMock).not.toHaveBeenCalled();
});

it('sends the sources and nothing else', async () => {
  fetchMock.mockResolvedValue(Response.json(reply));
  expect(
    await askMentor(access, 'issue', 'octo/demo#1', [source], signal),
  ).toEqual(reply);
  const body = fetchMock.mock.calls[0]?.[1]?.body as string;
  expect(JSON.parse(body)).toEqual({
    subject: 'octo/demo#1',
    sources: [{ title: 'README.md', url: source.url, start: 1, text: 'Hello' }],
  });
});

it.each([
  [429, { error: { code: 'ai_limited' } }, 'ai_limited'],
  // The answer has begun by the time it fails, so the status is a success.
  [200, { error: { code: 'ai_timeout' } }, 'ai_timeout'],
  [200, { surprise: true }, 'ai_failed'],
  [500, 'oops', 'ai_failed'],
])('explains a failure (%s, %j)', async (status, body, code) => {
  fetchMock.mockResolvedValue(
    Response.json(body, { status, headers: { 'retry-after': '60' } }),
  );
  await expect(
    askMentor(access, 'issue', 'octo/demo#1', [source], signal),
  ).rejects.toMatchObject({ code });
});

it('can be cancelled', async () => {
  fetchMock.mockImplementation(
    (_, init) =>
      new Promise((_, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(new DOMException('', 'AbortError'));
        });
      }),
  );
  const controller = new AbortController();
  const asking = askMentor(
    access,
    'issue',
    'octo/demo#1',
    [source],
    controller.signal,
  );
  controller.abort();
  await expect(asking).rejects.toMatchObject({ code: 'cancelled' });
});

it('keeps answers per account, once per subject, for a limited time', async () => {
  vi.useFakeTimers();
  vi.setSystemTime('2026-12-01T00:00:00Z');
  const answer = { subject: 'octo/demo#1', reply, sources: [source] };
  await keepAnswer('1', answer);
  await keepAnswer('1', answer);
  await keepAnswer('1', { ...answer, subject: 'octo/demo#2' });
  expect((await readKept('1')).map((k) => k.subject)).toEqual([
    'octo/demo#2',
    'octo/demo#1',
  ]);
  expect(await readKept('2')).toEqual([]);

  await forgetAnswers('1', 'octo/demo#2');
  expect(await readKept('1')).toHaveLength(1);
  vi.setSystemTime(Date.now() + (KEPT_DAYS * 86_400_000 + 1));
  expect(await readKept('1')).toEqual([]);
  expect(await browser.storage.local.get()).toEqual({});
});
