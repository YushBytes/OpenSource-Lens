import * as v from 'valibot';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import {
  clearCache,
  countCache,
  FRESH_MS,
  MAX_AGE_MS,
  MAX_ENTRIES,
} from '../cache';
import { GitHubClient, rateLimitItem, searchLimitItem } from './client';

const Name = v.object({ name: v.string() });
const guest = new GitHubClient({
  account: 'guest',
  baseUrl: 'https://api.test',
  headers: {},
});
const signal = new AbortController().signal;
const fetchMock = vi.fn<typeof fetch>();

const reply = (body: unknown, init: ResponseInit = {}) =>
  Promise.resolve(
    new Response(body === null ? null : JSON.stringify(body), init),
  );
const rate = (remaining: number, reset = Date.now() / 1000 + 600) => ({
  'x-ratelimit-limit': '60',
  'x-ratelimit-remaining': String(remaining),
  'x-ratelimit-reset': String(Math.floor(reset)),
});
const sentHeader = (call: number, name: string) =>
  new Headers(fetchMock.mock.calls[call]?.[1]?.headers).get(name);

beforeEach(() => {
  fakeBrowser.reset();
  vi.useFakeTimers({ now: new Date('2026-12-27T10:00:00Z') });
  vi.stubGlobal('fetch', fetchMock);
  vi.stubGlobal('navigator', { onLine: true });
  fetchMock.mockReset();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('GitHubClient', () => {
  it('keeps only known fields and reuses a recent response', async () => {
    fetchMock.mockImplementation(() => reply({ name: 'a', secret: 'x' }));
    const first = await guest.get('x', Name, { signal });
    const second = await guest.get('x', Name, { signal });
    expect(first.data).toEqual({ name: 'a' });
    expect(second).toEqual(first);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('revalidates with the ETag once the copy is old', async () => {
    fetchMock.mockImplementationOnce(() =>
      reply({ name: 'a' }, { headers: { etag: '"1"' } }),
    );
    fetchMock.mockImplementationOnce(() => reply(null, { status: 304 }));
    await guest.get('x', Name, { signal });
    vi.advanceTimersByTime(FRESH_MS + 1);
    const result = await guest.get('x', Name, { signal });
    expect(sentHeader(1, 'if-none-match')).toBe('"1"');
    expect(result).toMatchObject({
      data: { name: 'a' },
      fetchedAt: Date.now(),
      stale: null,
    });
  });

  it('drops entries that are too old to show', async () => {
    fetchMock.mockImplementationOnce(() =>
      reply({ name: 'a' }, { headers: { etag: '"1"' } }),
    );
    fetchMock.mockImplementationOnce(() => reply({ name: 'b' }));
    await guest.get('x', Name, { signal });
    vi.advanceTimersByTime(MAX_AGE_MS + 1);
    expect((await guest.get('x', Name, { signal })).data.name).toBe('b');
    expect(sentHeader(1, 'if-none-match')).toBeNull();
  });

  it('never shares cached data between accounts', async () => {
    fetchMock.mockImplementation(() => reply({ name: 'a' }));
    await guest.get('x', Name, { signal });
    const other = new GitHubClient({
      account: 'user-1',
      baseUrl: 'https://service.test/github',
      headers: { Authorization: 'Bearer t' },
    });
    await other.get('x', Name, { signal });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(sentHeader(0, 'authorization')).toBeNull();
    expect(sentHeader(1, 'authorization')).toBe('Bearer t');
  });

  it('bounds the cache and can clear it', async () => {
    fetchMock.mockImplementation(() => reply({ name: 'a' }));
    for (let i = 0; i < MAX_ENTRIES + 5; i++) {
      vi.advanceTimersByTime(1);
      await guest.get(`x${String(i)}`, Name, { signal });
    }
    expect(await countCache()).toBe(MAX_ENTRIES);
    await clearCache();
    expect(await countCache()).toBe(0);
  });

  it('stops sending requests until the rate limit resets', async () => {
    fetchMock.mockImplementation(() =>
      reply({}, { status: 403, headers: rate(0) }),
    );
    await expect(guest.get('x', Name, { signal })).rejects.toMatchObject({
      code: 'rate_limited',
      retryAt: Date.now() + 600_000,
    });
    await expect(guest.get('y', Name, { signal })).rejects.toMatchObject({
      code: 'rate_limited',
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(600_001);
    fetchMock.mockImplementation(() =>
      reply({ name: 'a' }, { headers: rate(59) }),
    );
    await guest.get('x', Name, { signal });
    expect(await rateLimitItem.getValue()).toMatchObject({
      remaining: 59,
      limit: 60,
    });
  });

  it('keeps the lowest count when parallel responses arrive out of order', async () => {
    const reset = Date.now() / 1000 + 600;
    for (const left of [40, 42, 41])
      fetchMock.mockImplementationOnce(() =>
        reply({ name: 'a' }, { headers: rate(left, reset) }),
      );
    await Promise.all(
      ['a', 'b', 'c'].map((p) => guest.get(p, Name, { signal })),
    );
    expect((await rateLimitItem.getValue())?.remaining).toBe(40);
  });

  it('honors retry-after for secondary limits', async () => {
    fetchMock.mockImplementation(() =>
      reply({}, { status: 403, headers: { ...rate(40), 'retry-after': '30' } }),
    );
    await expect(guest.get('x', Name, { signal })).rejects.toMatchObject({
      code: 'rate_limited',
      retryAt: Date.now() + 30_000,
    });
  });

  it('shows the saved copy, marked stale, when GitHub refuses', async () => {
    fetchMock.mockImplementationOnce(() => reply({ name: 'a' }));
    fetchMock.mockImplementationOnce(() =>
      reply({}, { status: 429, headers: { 'retry-after': '5' } }),
    );
    await guest.get('x', Name, { signal });
    const result = await guest.get('x', Name, { signal, force: true });
    expect(result.data.name).toBe('a');
    expect(result.stale?.code).toBe('rate_limited');
  });

  it('retries server errors, then recovers', async () => {
    fetchMock.mockImplementationOnce(() => reply({}, { status: 502 }));
    fetchMock.mockImplementationOnce(() =>
      Promise.reject(new TypeError('failed')),
    );
    fetchMock.mockImplementationOnce(() => reply({ name: 'a' }));
    const pending = guest.get('x', Name, { signal });
    await vi.runAllTimersAsync();
    expect((await pending).data.name).toBe('a');
  });

  it('gives up after three attempts', async () => {
    fetchMock.mockImplementation(() => reply({}, { status: 500 }));
    const pending = expect(
      guest.get('x', Name, { signal }),
    ).rejects.toMatchObject({ code: 'network' });
    await vi.runAllTimersAsync();
    await pending;
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('cancels while waiting and writes nothing', async () => {
    fetchMock.mockImplementation(() => reply({}, { status: 500 }));
    const controller = new AbortController();
    const pending = expect(
      guest.get('x', Name, { signal: controller.signal }),
    ).rejects.toMatchObject({ code: 'cancelled' });
    await vi.advanceTimersByTimeAsync(100);
    controller.abort();
    await pending;
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(await countCache()).toBe(0);
  });

  it.each([
    [401, 'session_expired'],
    [403, 'forbidden'],
    [404, 'not_found'],
    [410, 'not_found'],
    [422, 'invalid_response'],
  ])('reports %i as %s', async (status, code) => {
    fetchMock.mockImplementation(() => reply({}, { status }));
    await expect(guest.get('x', Name, { signal })).rejects.toMatchObject({
      code,
    });
  });

  it('rejects unexpected data instead of showing it', async () => {
    fetchMock.mockImplementation(() => reply({ name: 5 }));
    await expect(guest.get('x', Name, { signal })).rejects.toMatchObject({
      code: 'invalid_response',
    });
    expect(await countCache()).toBe(0);
  });

  it('follows pages up to the limit', async () => {
    fetchMock.mockImplementation((url) => {
      const page = Number(new URL(url as string).searchParams.get('page'));
      const link = `<https://api.github.com/x?per_page=1&page=${String(page + 1)}>; rel="next", <https://api.github.com/x?per_page=1&page=9>; rel="last"`;
      return reply([{ name: String(page) }], { headers: { link } });
    });
    const result = await guest.getPages('x?per_page=1', v.array(Name), {
      signal,
      maxPages: 3,
    });
    expect(result).toEqual({
      items: [{ name: '1' }, { name: '2' }, { name: '3' }],
      complete: false,
    });
    expect(
      (await guest.get('x?per_page=1&page=1', v.array(Name), { signal }))
        .lastPage,
    ).toBe(9);
  });

  it('counts the search limit apart from the hourly limit', async () => {
    fetchMock.mockImplementationOnce(() =>
      reply({}, { status: 403, headers: rate(0) }),
    );
    fetchMock.mockImplementation(() =>
      reply({ name: 'a' }, { headers: rate(50) }),
    );
    await expect(
      guest.get('search/repositories?q=a', Name, { signal }),
    ).rejects.toMatchObject({ code: 'search_limited' });
    await expect(
      guest.get('search/repositories?q=b', Name, { signal }),
    ).rejects.toMatchObject({ code: 'search_limited' });
    expect((await guest.get('x', Name, { signal })).data.name).toBe('a');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(await rateLimitItem.getValue()).toMatchObject({ remaining: 50 });
    expect(await searchLimitItem.getValue()).toMatchObject({ remaining: 0 });
  });

  it('explains a search that GitHub refuses', async () => {
    fetchMock.mockImplementation(() => reply({}, { status: 422 }));
    await expect(
      guest.get('search/repositories?q=a', Name, { signal }),
    ).rejects.toMatchObject({ code: 'invalid_search' });
  });

  it('sends one request for identical questions asked together', async () => {
    fetchMock.mockImplementation(() => reply({ name: 'a' }));
    const answers = await Promise.all(
      [1, 2, 3].map(() => guest.get('x', Name, { signal })),
    );
    expect(answers.map(({ data }) => data.name)).toEqual(['a', 'a', 'a']);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('keeps a shared request alive until the last asker leaves', async () => {
    let sent: AbortSignal | null | undefined;
    fetchMock.mockImplementation((_, init) => {
      sent = init?.signal;
      return new Promise((_, reject) => {
        sent?.addEventListener('abort', () => {
          reject(new DOMException('Aborted', 'AbortError'));
        });
      });
    });
    const [first, second] = [new AbortController(), new AbortController()];
    const answers = [first, second].map(({ signal }) =>
      guest.get('x', Name, { signal }).catch((e: unknown) => e),
    );
    await vi.waitFor(() => {
      expect(sent).toBeDefined();
    });
    first.abort();
    expect(await answers[0]).toMatchObject({ code: 'cancelled' });
    expect(sent?.aborted).toBe(false);
    second.abort();
    expect(await answers[1]).toMatchObject({ code: 'cancelled' });
    expect(sent?.aborted).toBe(true);
  });
});
