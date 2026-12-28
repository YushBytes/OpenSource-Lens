import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { browser } from 'wxt/browser';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { countCache, writeCache } from './cache';
import {
  accountSignal,
  challengeFor,
  connect,
  disconnect,
  endSession,
  getAccess,
  getAccount,
  readRedirect,
} from './session';

const REDIRECT = 'https://abc.chromiumapp.org/github';
const token = (letter: string) => letter.repeat(43);
const launch =
  vi.fn<(options: { url: string }) => Promise<string | undefined>>();
const fetchMock = vi.fn<typeof fetch>();
let user = { id: 1, login: 'octocat' };
let lifetime = 60_000;
let issued = 0;

const json = (body: unknown, status = 200) =>
  Promise.resolve(Response.json(body, { status }));
const approve = ({ url }: { url: string }) =>
  Promise.resolve(
    `${REDIRECT}?code=${token('c')}&state=${new URL(url).searchParams.get('state') ?? ''}`,
  );
const deletes = () =>
  fetchMock.mock.calls.filter(([, init]) => init?.method === 'DELETE');

beforeEach(() => {
  fakeBrowser.reset();
  user = { id: 1, login: 'octocat' };
  lifetime = 60_000;
  issued = 0;
  launch.mockReset().mockImplementation(approve);
  vi.stubGlobal('fetch', fetchMock);
  Object.assign(browser, {
    identity: { getRedirectURL: () => REDIRECT, launchWebAuthFlow: launch },
  });
  fetchMock.mockReset().mockImplementation((_, init) => {
    if (init?.method === 'POST')
      return json({
        token: token(String(issued++)),
        user,
        expires_at: new Date(Date.now() + lifetime).toISOString(),
      });
    if (init?.method === 'DELETE') return json({ github_token_revoked: true });
    return json({ status: 'ok' });
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const saveSomething = (account: string) =>
  writeCache(account, 'x', {
    body: 1,
    etag: null,
    nextPage: null,
    lastPage: null,
    fetchedAt: Date.now(),
  });

describe('sign-in', () => {
  it('connects, proving it started the sign-in', async () => {
    expect(await connect()).toMatchObject({
      status: 'connected',
      login: 'octocat',
    });
    const url = new URL(launch.mock.calls[0]?.[0].url ?? '');
    const body = JSON.parse(
      fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')?.[1]
        ?.body as string,
    ) as { code_verifier: string };
    expect(url.searchParams.get('code_challenge')).toBe(
      await challengeFor(body.code_verifier),
    );
    expect((await getAccess()).account).toBe('user-1');
  });

  it('matches the PKCE example from RFC 7636', async () => {
    expect(
      await challengeFor('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'),
    ).toBe('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
  });

  it('opens one window for simultaneous requests', async () => {
    await Promise.all([connect(), connect()]);
    expect(launch).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['another state', `${REDIRECT}?code=c&state=other`, 'sign_in_failed'],
    [
      'another address',
      'https://evil.example/?code=c&state=s',
      'sign_in_failed',
    ],
    [
      'a look-alike address',
      `${REDIRECT}.evil.example/?code=c&state=s`,
      'sign_in_failed',
    ],
    ['no address', undefined, 'sign_in_failed'],
    ['no code', `${REDIRECT}?state=s`, 'sign_in_failed'],
    ['a refusal', `${REDIRECT}?error=access_denied&state=s`, 'cancelled'],
    [
      'a GitHub error',
      `${REDIRECT}?error=github_error&state=s`,
      'sign_in_failed',
    ],
  ])('rejects %s', (_, address, code) => {
    expect(() => readRedirect(address, REDIRECT, 's')).toThrow(code);
  });

  it('stays a guest when the window is closed', async () => {
    launch.mockRejectedValue(new Error('closed'));
    await expect(connect()).rejects.toMatchObject({ code: 'cancelled' });
    expect(await getAccount()).toEqual({ status: 'guest', expiredLogin: null });
  });

  it('does not open a window when the service is down', async () => {
    fetchMock.mockRejectedValue(new TypeError('failed'));
    await expect(connect()).rejects.toMatchObject({
      code: 'service_unavailable',
    });
    expect(launch).not.toHaveBeenCalled();
  });
});

describe('session end', () => {
  it('signs out everywhere and clears account data', async () => {
    await connect();
    await saveSomething('user-1');
    const scope = accountSignal();
    expect(await disconnect()).toEqual({ revoked: true });
    expect(scope.aborted).toBe(true);
    expect(deletes()).toHaveLength(1);
    expect(await countCache()).toBe(0);
    expect((await getAccess()).headers).toEqual({});
  });

  it('signs out locally even when the service is down', async () => {
    await connect();
    fetchMock.mockRejectedValue(new TypeError('failed'));
    expect(await disconnect()).toEqual({ revoked: false });
    expect(await getAccount()).toMatchObject({ status: 'guest' });
  });

  it('replaces the old account when switching', async () => {
    await connect();
    await saveSomething('user-1');
    user = { id: 2, login: 'hubot' };
    expect(await connect()).toMatchObject({ login: 'hubot' });
    expect(new Headers(deletes()[0]?.[1]?.headers).get('authorization')).toBe(
      `Bearer ${token('0')}`,
    );
    expect(await countCache()).toBe(0);
    expect((await getAccess()).account).toBe('user-2');
  });

  it('becomes a guest who can reconnect after expiry', async () => {
    lifetime = -1;
    await connect();
    expect(await getAccount()).toEqual({
      status: 'guest',
      expiredLogin: 'octocat',
    });
    expect((await getAccess()).account).toBe('guest');
  });

  it('remembers who to reconnect after GitHub access is revoked', async () => {
    await connect();
    await endSession();
    expect(await getAccount()).toEqual({
      status: 'guest',
      expiredLogin: 'octocat',
    });
  });
});
