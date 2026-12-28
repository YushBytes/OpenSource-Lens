import { browser } from 'wxt/browser';
import { defineBackground } from 'wxt/utils/define-background';
import { clearCache, countCache } from '@/lib/cache';
import { LensError } from '@/lib/errors';
import { GitHubClient, rateLimitItem } from '@/lib/github/client';
import { loadPage } from '@/lib/github/load';
import { serve } from '@/lib/messages';
import {
  accountSignal,
  connect,
  disconnect,
  endSession,
  getAccess,
  getAccount,
} from '@/lib/session';

/** Keeps no state of its own: the browser can stop this worker at any time. */
export default defineBackground(() => {
  browser.runtime.onInstalled.addListener(({ reason }) => {
    if (reason === 'install') {
      void browser.tabs.create({
        url: browser.runtime.getURL('/welcome.html'),
      });
    }
  });

  serve({
    'account.get': async () => ({
      account: await getAccount(),
      rateLimit: await rateLimitItem.getValue(),
    }),
    'account.connect': connect,
    'account.disconnect': disconnect,
    'page.load': async ({ page, force }, signal) => {
      try {
        const access = await getAccess();
        return await loadPage(new GitHubClient(access), page, {
          signal: AbortSignal.any([signal, accountSignal()]),
          force,
        });
      } catch (error) {
        if (LensError.from(error).code === 'session_expired')
          await endSession();
        throw error;
      }
    },
    'data.usage': async () => ({ cachedResponses: await countCache() }),
    'data.clearCache': async () => {
      await clearCache();
      return null;
    },
    'data.deleteAll': async () => {
      const result = await disconnect();
      await browser.storage.session.clear();
      await browser.storage.local.clear();
      return result;
    },
  });
});
