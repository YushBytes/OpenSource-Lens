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
/** GitHub counts searches separately, by the minute. */
export const searchLimitItem = storage.defineItem<RateLimit>(
  'session:searchLimit',
);

const limitFor = (path: string) =>
  path.startsWith('search/') ? searchLimitItem : rateLimitItem;

let saving = Promise.resolve();

/** Parallel responses arrive out of order, so keep the lowest count seen in each window. */
function saveRateLimit(item: typeof rateLimitItem, next: RateLimit) {
  saving = saving.then(async () => {
    const last = await item.getValue();
    const sameWindow =
      last?.account === next.account && last.resetAt === next.resetAt;
    await item.setValue(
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
  /** How long a cached copy counts as recent. */
  freshMs?: number;
}

interface Job {
  promise: Promise<Fetched<unknown>>;
  controller: AbortController;
  waiting: number;
}
const jobs = new Map<string, Job>();

/** Identical requests share one answer. It is cancelled only when nobody waits for it any more. */
function share<T>(
  key: string,
  signal: AbortSignal,
  start: (signal: AbortSignal) => Promise<Fetched<T>>,
): Promise<Fetched<T>> {
  if (signal.aborted) return Promise.reject(new LensError('cancelled'));
  let job = jobs.get(key);
  if (!job) {
    const controller = new AbortController();
    job = { promise: start(controller.signal), controller, waiting: 0 };
    jobs.set(key, job);
  }
  const current = job;
  const forget = () => {
    if (jobs.get(key) === current) jobs.delete(key);
  };
  current.waiting++;
  return new Promise((resolve, reject) => {
    const leave = () => {
      if (--current.waiting === 0) {
        forget();
        current.controller.abort();
      }
      reject(new LensError('cancelled'));
    };
    signal.addEventListener('abort', leave, { once: true });
    void current.promise
      .finally(() => {
        signal.removeEventListener('abort', leave);
        forget();
      })
      .then((value) => {
        resolve(value as Fetched<T>);
      }, reject);
  });
}

export class GitHubClient {
  constructor(private readonly access: GitHubAccess) {}

  get<S extends v.GenericSchema>(
    path: string,
    schema: S,
    { signal, ...options }: Options,
  ): Promise<Fetched<v.InferOutput<S>>> {
    const key = `${this.access.account} ${String(options.force)} ${path}`;
    return share(key, signal, (shared) =>
      this.load(path, schema, { ...options, signal: shared }),
    );
  }

  /** The saved copy of any age, or `null`. Never asks GitHub. */
  async peek<S extends v.GenericSchema>(
    path: string,
    schema: S,
  ): Promise<Fetched<v.InferOutput<S>> | null> {
    const cached = await readCache(this.access.account, path);
    const saved = cached && v.safeParse(schema, cached.body);
    return cached && saved?.success
      ? { ...cached, data: saved.output, stale: null }
      : null;
  }

  private async load<S extends v.GenericSchema>(
    path: string,
    schema: S,
    { signal, force = false, freshMs = FRESH_MS }: Options,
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
    if (usable && !force && Date.now() - usable.fetchedAt < freshMs) {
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
      const canUseSaved = [
        'network',
        'offline',
        'rate_limited',
        'search_limited',
        'timeout',
      ];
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
    const limit = limitFor(path);
    const limited =
      limit === searchLimitItem ? 'search_limited' : 'rate_limited';
    const rate = await limit.getValue();
    if (
      rate?.account === this.access.account &&
      rate.blockedUntil > Date.now()
    ) {
      throw new LensError(limited, rate.blockedUntil);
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
          await this.check(response, limit, limited);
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

  private async check(
    response: Response,
    limitItem: typeof rateLimitItem,
    limited: 'rate_limited' | 'search_limited',
  ) {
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
      await saveRateLimit(limitItem, {
        account: this.access.account,
        limit,
        remaining,
        resetAt: reset * 1000,
        blockedUntil,
      });
    }
    if (refused) throw new LensError(limited, blockedUntil);
    if (response.status === 422 && limitItem === searchLimitItem)
      throw new LensError('invalid_search');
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
