import * as v from 'valibot';
import { browser } from 'wxt/browser';

/**
 * API responses, kept in memory by the browser and gone when it closes. Keys include the account,
 * so one account never reads another's data. Raise the version when a stored shape changes: old
 * entries are then ignored and removed.
 */
const ROOT = 'cache:';
const VERSION = 'v2';
export const FRESH_MS = 5 * 60_000;
export const MAX_AGE_MS = 24 * 60 * 60_000;
export const MAX_ENTRIES = 150;
const MAX_ENTRY_CHARS = 200_000;

const EntrySchema = v.object({
  body: v.unknown(),
  etag: v.nullable(v.string()),
  nextPage: v.nullable(v.number()),
  lastPage: v.nullable(v.number()),
  fetchedAt: v.number(),
});
export type CacheEntry = v.InferOutput<typeof EntrySchema>;

const keyFor = (account: string, path: string) =>
  `${ROOT}${VERSION}:${account}:${path}`;

async function entries() {
  const all = await browser.storage.session.get(null);
  return Object.entries(all).filter(([key]) => key.startsWith(ROOT));
}

export async function readCache(account: string, path: string) {
  const key = keyFor(account, path);
  const stored = await browser.storage.session.get(key);
  const entry = v.safeParse(EntrySchema, stored[key]);
  if (!entry.success) return null;
  return Date.now() - entry.output.fetchedAt < MAX_AGE_MS ? entry.output : null;
}

export async function writeCache(
  account: string,
  path: string,
  entry: CacheEntry,
) {
  if (JSON.stringify(entry).length > MAX_ENTRY_CHARS) return;
  await browser.storage.session.set({ [keyFor(account, path)]: entry });

  const oldest = Date.now() - MAX_AGE_MS;
  const all = (await entries())
    .map(([key, value]) => ({
      key,
      at: v.is(EntrySchema, value) ? value.fetchedAt : 0,
    }))
    .sort((a, b) => b.at - a.at);
  const remove = all.filter(
    ({ key, at }, index) =>
      index >= MAX_ENTRIES ||
      at < oldest ||
      !key.startsWith(`${ROOT}${VERSION}:`),
  );
  await browser.storage.session.remove(remove.map(({ key }) => key));
}

export async function clearCache() {
  await browser.storage.session.remove((await entries()).map(([key]) => key));
}

export async function countCache() {
  return (await entries()).length;
}
