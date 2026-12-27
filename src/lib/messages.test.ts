import { beforeEach, describe, expect, it, vi } from 'vitest';
import { browser } from 'wxt/browser';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { LensError } from './errors';
import { answer, isTrustedSender, type Handlers } from './messages';

const signal = new AbortController().signal;
const load = vi.fn();
const handlers = { 'page.load': load } as unknown as Handlers;

beforeEach(() => {
  fakeBrowser.reset();
  load.mockReset();
});

describe('messages', () => {
  it('trusts only this extension’s own pages', () => {
    const { id } = browser.runtime;
    const page = browser.runtime.getURL('/popup.html');
    expect(isTrustedSender({ id, url: page })).toBe(true);
    expect(isTrustedSender({ id, url: 'https://github.com/a/b' })).toBe(false);
    expect(isTrustedSender({ id: 'other', url: page })).toBe(false);
    expect(isTrustedSender({ id })).toBe(false);
    expect(isTrustedSender(undefined)).toBe(false);
  });

  it.each([
    null,
    'page.load',
    { type: 'unknown' },
    { type: 'page.load' },
    {
      type: 'page.load',
      force: false,
      page: { kind: 'profile', login: '../user' },
    },
    {
      type: 'page.load',
      force: false,
      page: { kind: 'repository', owner: 'a', repo: '..' },
    },
  ])('refuses %j', async (message) => {
    expect(await answer(handlers, message, signal)).toMatchObject({
      ok: false,
    });
    expect(load).not.toHaveBeenCalled();
  });

  it('passes known errors on and hides the details of others', async () => {
    const message = {
      type: 'page.load',
      force: false,
      page: { kind: 'profile', login: 'a' },
    };
    load.mockRejectedValueOnce(new LensError('rate_limited', 5));
    expect(await answer(handlers, message, signal)).toEqual({
      ok: false,
      error: { code: 'rate_limited', retryAt: 5 },
    });
    load.mockRejectedValueOnce(new Error('token ghu_x'));
    expect(await answer(handlers, message, signal)).toEqual({
      ok: false,
      error: { code: 'internal' },
    });
  });
});
