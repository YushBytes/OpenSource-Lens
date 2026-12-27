import * as v from 'valibot';
import { storage } from 'wxt/utils/storage';
import { FRESH_MS, readCache, writeCache, type CacheEntry } from '../cache';
import { LensError, type LensErrorData } from '../errors';

const TIMEOUT_MS = 10_000;
const RETRY_DELAYS_MS = [300, 900];

/** How requests reach GitHub: directly as a guest, or through the sign-in service. */
export interface GitHubAccess {
  account: string;
  baseUrl: string;
  headers: Record<string, string>;
}

export interface Fetched<T> {
  data: T;
  fetchedAt: number;
  /** Why the data is old, when GitHub could not be asked for a newer copy. */
  stale: LensErrorData | null;
  nextPage: number | null;
  lastPage: number | null;
}

export const RateLimitSchema = v.object({
  account: v.string(),
  limit: v.number(),
  remaining: v.number(),
  resetAt: v.number(),
  /** GitHub refused a request; send nothing before this time. */
  blockedUntil: v.number(),
});
export type RateLimit = v.InferOutput<typeof RateLimitSchema>;
export const rateLimitItem = storage.defineItem<RateLimit>('session:rateLimit');

let saving = Promise.resolve();

/** Parallel responses arrive out of order, so keep the lowest count seen in each window. */
function saveRateLimit(next: RateLimit) {
  saving = saving.then(async () => {
    const last = await rateLimitItem.getValue();
    const sameWindow =
      last?.account === next.account && last.resetAt === next.resetAt;
    await rateLimitItem.setValue(
      sameWindow
        ? {
            ...next,
            remaining: Math.min(last.remaining, next.remaining),
            blockedUntil: Math.max(last.blockedUntil, next.blockedUntil),
          }
        : next,
    );
  });
  return saving;
}

interface Options {
  signal: AbortSignal;
  /** Ask GitHub even when the cached copy is recent. */
  force?: boolean;
}

export class GitHubClient {
  constructor(private readonly access: GitHubAccess) {}

  async get<S extends v.GenericSchema>(
    path: string,
    schema: S,
    { signal, force = false }: Options,
  ): Promise<Fetched<v.InferOutput<S>>> {
    const cached = await readCache(this.access.account, path);
    const saved = cached && v.safeParse(schema, cached.body);
    const reuse = (entry: CacheEntry, stale: LensErrorData | null) => ({
      data: v.parse(schema, entry.body),
      fetchedAt: entry.fetchedAt,
      stale,
      nextPage: entry.nextPage,
      lastPage: entry.lastPage,
    });
    const usable = cached && saved?.success ? cached : null;
    if (usable && !force && Date.now() - usable.fetchedAt < FRESH_MS) {
      return reuse(usable, null);
    }

    try {
      const { response, text } = await this.send(path, usable?.etag, signal);
      const entry =
        response.status === 304 && usable
          ? { ...usable, fetchedAt: Date.now() }
          : parseEntry(schema, response, text);
      if (signal.aborted) throw new LensError('cancelled');
      await writeCache(this.access.account, path, entry);
      return reuse(entry, null);
    } catch (thrown) {
      const error = LensError.from(thrown);
      const canUseSaved = ['network', 'offline', 'rate_limited', 'timeout'];
      if (usable && canUseSaved.includes(error.code)) {
        return reuse(usable, error.toJSON());
      }
      throw error;
    }
  }

  /** Follows GitHub's `Link` header, up to `maxPages`. */
  async getPages<S extends v.GenericSchema<unknown, unknown[]>>(
    path: string,
    schema: S,
    { maxPages, ...options }: Options & { maxPages: number },
  ) {
    const items: v.InferOutput<S>[number][] = [];
    let page: number | null = 1;
    for (let count = 0; page && count < maxPages; count++) {
      const result: Fetched<v.InferOutput<S>> = await this.get(
        `${path}&page=${String(page)}`,
        schema,
        options,
      );
      items.push(...result.data);
      page = result.nextPage;
    }
    return { items, complete: page === null };
  }

  private async send(
    path: string,
    etag: string | null | undefined,
    signal: AbortSignal,
  ) {
    const rate = await rateLimitItem.getValue();
    if (
      rate?.account === this.access.account &&
      rate.blockedUntil > Date.now()
    ) {
      throw new LensError('rate_limited', rate.blockedUntil);
    }

    for (let attempt = 0; ; attempt++) {
      const delay = RETRY_DELAYS_MS[attempt];
      const timeout = AbortSignal.timeout(TIMEOUT_MS);
      try {
        const response = await fetch(`${this.access.baseUrl}/${path}`, {
          headers: {
            Accept: 'application/vnd.github+json',
            ...this.access.headers,
            ...(etag && { 'If-None-Match': etag }),
          },
          // This client owns caching. Without this the browser would hide 304 responses.
          cache: 'no-store',
          credentials: 'omit',
          signal: AbortSignal.any([signal, timeout]),
        });
        const text = await response.text();
        if (response.status < 500) {
          await this.check(response);
          return { response, text };
        }
      } catch (error) {
        if (error instanceof LensError) throw error;
        if (signal.aborted) throw new LensError('cancelled');
        if (timeout.aborted) throw new LensError('timeout');
        if (!navigator.onLine) throw new LensError('offline');
      }
      if (delay === undefined) throw new LensError('network');
      await wait(delay, signal);
    }
  }

  private async check(response: Response) {
    const header = (name: string) => {
      const value = response.headers.get(name);
      return value === null ? null : Number(value);
    };
    const remaining = header('x-ratelimit-remaining');
    const limit = header('x-ratelimit-limit');
    const reset = header('x-ratelimit-reset');
    const retryAfter = header('retry-after');

    const refused =
      response.status === 429 ||
      (response.status === 403 && (remaining === 0 || retryAfter !== null));
    // GitHub asks clients to wait a minute when it gives no time.
    const blockedUntil = !refused
      ? 0
      : retryAfter !== null
        ? Date.now() + retryAfter * 1000
        : remaining === 0 && reset !== null
          ? reset * 1000
          : Date.now() + 60_000;

    if (limit !== null && remaining !== null && reset !== null) {
      await saveRateLimit({
        account: this.access.account,
        limit,
        remaining,
        resetAt: reset * 1000,
        blockedUntil,
      });
    }
    if (refused) throw new LensError('rate_limited', blockedUntil);
    if (response.status === 401) throw new LensError('session_expired');
    if (response.status === 404 || response.status === 410) {
      throw new LensError('not_found');
    }
    if (response.status === 403 || response.status === 451) {
      throw new LensError('forbidden');
    }
    if (!response.ok && response.status !== 304) {
      throw new LensError('invalid_response');
    }
  }
}

function parseEntry(
  schema: v.GenericSchema,
  response: Response,
  text: string,
): CacheEntry {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new LensError('invalid_response');
  }
  const body = v.safeParse(schema, json);
  if (!body.success) throw new LensError('invalid_response');
  const link = response.headers.get('link') ?? '';
  const pageFor = (rel: string) => {
    const page = new RegExp(`[?&]page=(\\d+)[^>]*>; rel="${rel}"`).exec(link);
    return page ? Number(page[1]) : null;
  };
  return {
    body: body.output,
    etag: response.headers.get('etag'),
    nextPage: pageFor('next'),
    lastPage: pageFor('last'),
    fetchedAt: Date.now(),
  };
}

function wait(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const stop = () => {
      clearTimeout(timer);
      reject(new LensError('cancelled'));
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', stop);
      resolve();
    }, ms);
    signal.addEventListener('abort', stop, { once: true });
  });
}
