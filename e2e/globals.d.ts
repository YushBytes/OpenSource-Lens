import type { browser } from 'wxt/browser';

declare global {
  /** Exists inside `worker.evaluate`, which runs in the extension. */
  const chrome: typeof browser;
}
