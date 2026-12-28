import { storage } from 'wxt/utils/storage';

export const THEMES = ['system', 'light', 'dark'] as const;
export type Theme = (typeof THEMES)[number];

/** Kept on disk, like the library. Raise `version` and add a migration when the shape changes. */
export const preferences = storage.defineItem<{ theme: Theme }>(
  'local:preferences',
  { version: 1, fallback: { theme: 'system' } },
);
