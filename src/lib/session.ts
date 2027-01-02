import * as v from 'valibot';
import { browser } from 'wxt/browser';
import { storage } from 'wxt/utils/storage';
import { clearCache } from './cache';
import { API_URL, GITHUB_API_URL, HAS_SERVICE } from './config';
import { LensError } from './errors';
import {
  rateLimitItem,
  searchLimitItem,
  type GitHubAccess,
} from './github/client';

const TIMEOUT_MS = 10_000;

const SessionSchema = v.object({
  token: v.pipe(v.string(), v.minLength(43)),
  user: v.object({ id: v.number(), login: v.string() }),
  expires_at: v.pipe(v.string(), v.isoTimestamp()),
});
type Session = v.InferOutput<typeof SessionSchema>;

/**
 * Held in memory by the browser, never on disk, and hidden from web pages. This is this
 * extension's own session token; the GitHub token never leaves the sign-in service.
 */
const sessionItem = storage.defineItem<Session>('session:session');
const endedItem = storage.defineItem<{ login: string }>('session:ended');

export type Account =
  | { status: 'connected'; login: string; expiresAt: number }
  | {
      status: 'guest';
      /** Set when a session ended by itself, so the interface can offer to reconnect. */
      expiredLogin: string | null;
    };

export async function getAccount(): Promise<Account> {
  const session = await readSession();
  if (session) {
    return {
      status: 'connected',
      login: session.user.login,
      expiresAt: Date.parse(session.expires_at),
    };
  }
  const ended = await endedItem.getValue();
  return { status: 'guest', expiredLogin: ended?.login ?? null };
}

export async function getAccess(): Promise<GitHubAccess> {
  const session = await readSession();
  return session
    ? {
        account: `user-${String(session.user.id)}`,
        baseUrl: `${API_URL}/github`,
        headers: { Authorization: `Bearer ${session.token}` },
      }
    : { account: 'guest', baseUrl: GITHUB_API_URL, headers: {} };
}

async function readSession(): Promise<Session | null> {
  const stored = await sessionItem.getValue();
  if (!stored) return null;
  if (
    v.is(SessionSchema, stored) &&
    Date.parse(stored.expires_at) > Date.now()
  ) {
    return stored;
  }
  await endSession();
  return null;
}

/** The session stopped working by itself: it expired, or access was revoked on GitHub. */
export async function endSession() {
  const session = await sessionItem.getValue();
  await forgetAccount();
  if (session) await endedItem.setValue({ login: session.user.login });
}

let accountScope = new AbortController();

/** Aborts when the account changes, so late responses cannot refill the cleared cache. */
export const accountSignal = () => accountScope.signal;

async function forgetAccount() {
  accountScope.abort();
  accountScope = new AbortController();
  await Promise.all([
    sessionItem.removeValue(),
    endedItem.removeValue(),
    rateLimitItem.removeValue(),
    searchLimitItem.removeValue(),
    clearCache(),
  ]);
}

let connecting: Promise<Account> | null = null;

/** Opens GitHub's sign-in window. Calls made while it is open share the same attempt. */
export function connect(): Promise<Account> {
  connecting ??= signIn().finally(() => {
    connecting = null;
  });
  return connecting;
}

async function signIn(): Promise<Account> {
  const health = HAS_SERVICE
    ? await callService('/health').catch(() => null)
    : null;
  if (!health?.ok) throw new LensError('service_unavailable');

  const redirectUri = browser.identity.getRedirectURL('github');
  const state = randomToken();
  const verifier = randomToken();
  const query = new URLSearchParams({
    redirect_uri: redirectUri,
    state,
    code_challenge: await challengeFor(verifier),
  });
  let address: string | undefined;
  try {
    address = await browser.identity.launchWebAuthFlow({
      url: `${API_URL}/auth/github/start?${query.toString()}`,
      interactive: true,
    });
  } catch {
    // The browser reports a closed window and a failed page the same way.
    throw new LensError('cancelled');
  }
  const code = readRedirect(address, redirectUri, state);

  const response = await callService('/auth/session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code, code_verifier: verifier }),
  }).catch(() => null);
  const session = v.safeParse(
    SessionSchema,
    response?.ok ? await response.json().catch(() => null) : null,
  );
  if (!session.success) throw new LensError('sign_in_failed');

  const previous = await sessionItem.getValue();
  await forgetAccount();
  await sessionItem.setValue(session.output);
  if (previous) await endRemotely(previous);
  return getAccount();
}

export function readRedirect(
  address: string | undefined,
  redirectUri: string,
  state: string,
): string {
  if (!address?.startsWith(`${redirectUri}?`)) {
    throw new LensError('sign_in_failed');
  }
  const params = new URL(address).searchParams;
  // A different state means this answer belongs to a sign-in we did not start.
  if (params.get('state') !== state) throw new LensError('sign_in_failed');
  if (params.get('error') === 'access_denied') throw new LensError('cancelled');
  const code = params.get('code');
  if (!code) throw new LensError('sign_in_failed');
  return code;
}

/** Always signs out here. Reports whether GitHub confirmed that the token was revoked. */
export async function disconnect(): Promise<{ revoked: boolean }> {
  const session = await sessionItem.getValue();
  await forgetAccount();
  return { revoked: session ? await endRemotely(session) : true };
}

async function endRemotely(session: Session): Promise<boolean> {
  try {
    const response = await callService('/auth/session', {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${session.token}` },
    });
    // 401 means the service had already ended the session.
    if (response.status === 401) return true;
    const body = v.safeParse(
      v.object({ github_token_revoked: v.boolean() }),
      await response.json(),
    );
    return body.success && body.output.github_token_revoked;
  } catch {
    return false;
  }
}

function callService(path: string, init?: RequestInit) {
  return fetch(`${API_URL}${path}`, {
    ...init,
    cache: 'no-store',
    credentials: 'omit',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
}

const base64Url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');

const randomToken = () => base64Url(crypto.getRandomValues(new Uint8Array(32)));

export async function challengeFor(verifier: string): Promise<string> {
  const bytes = new TextEncoder().encode(verifier);
  return base64Url(
    new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)),
  );
}
