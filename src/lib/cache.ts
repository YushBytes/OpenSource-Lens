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
/** The browser allows 10 MB in all, and refuses to store anything more after that. */
export const MAX_TOTAL_CHARS = 5_000_000;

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
  try {
    await browser.storage.session.set({ [keyFor(account, path)]: entry });
  } catch {
    // Full. A page must not fail because its copy could not be kept.
    await clearCache();
    return;
  }
  // Reading everything is slow when much is stored, so writes at the same time share one round.
  cleaning ??= clean().finally(() => {
    cleaning = null;
  });
  await cleaning;
}

let cleaning: Promise<void> | null = null;

/** Keeps the newest entries, within the number and the total size. */
async function clean() {
  const oldest = Date.now() - MAX_AGE_MS;
  let total = 0;
  const remove = (await entries())
    .map(([key, value]) => ({
      key,
      at: v.is(EntrySchema, value) ? value.fetchedAt : 0,
      size: JSON.stringify(value).length,
    }))
    .sort((a, b) => b.at - a.at)
    .filter(({ key, at, size }, index) => {
      total += size;
      return (
        index >= MAX_ENTRIES ||
        total > MAX_TOTAL_CHARS ||
        at < oldest ||
        !key.startsWith(`${ROOT}${VERSION}:`)
      );
    });
  if (remove.length > 0)
    await browser.storage.session.remove(remove.map(({ key }) => key));
}

export async function clearCache() {
  await browser.storage.session.remove((await entries()).map(([key]) => key));
}

export async function countCache() {
  return (await entries()).length;
}
