import * as v from 'valibot';
import { browser } from 'wxt/browser';
import { defineBackground } from 'wxt/utils/define-background';
import { clearCache, countCache, readCache, writeCache } from '@/lib/cache';
import { LensError } from '@/lib/errors';
import {
  GitHubClient,
  rateLimitItem,
  searchLimitItem,
} from '@/lib/github/client';
import { loadActivity } from '@/lib/github/activity';
import { recommend, search, suggestProfile } from '@/lib/github/discover';
import {
  loadIssue,
  loadIssueActivity,
  searchIssues,
} from '@/lib/github/issues';
import { digestOf, loadPlan } from '@/lib/github/plan';
import { loadReview } from '@/lib/github/review';
import { loadPage } from '@/lib/github/load';
import { research } from '@/lib/github/research';
import {
  countElsewhere,
  importGuest,
  markIssue,
  readLibrary,
  removeMilestone,
  removeRepository,
  saveMilestone,
  saveProfile,
  saveRepository,
} from '@/lib/library';
import { hasPreferences } from '@/lib/recommend';
import {
  askMentor,
  forgetAnswers,
  keepAnswer,
  MentorReplySchema,
  mentorStatus,
  readKept,
} from '@/lib/mentor';
import {
  canNotify,
  changeItem,
  checkWatched,
  clearRead,
  deleteWatching,
  markEvents,
  markSeen,
  nextCheck,
  onAlarm,
  readWatching,
  schedule,
  setWatchSettings,
  stopWatching,
  unwatch,
  watch,
} from '@/lib/watch';
import { nameSubject, serve, type Subject } from '@/lib/messages';
import { portfolioSources } from '@/lib/portfolio';
import {
  accountSignal,
  connect,
  disconnect,
  endSession,
  getAccess,
  getAccount,
} from '@/lib/session';

/** Searches per refresh. Guests get 10 a minute from GitHub, connected accounts 30. */
const GUEST_SEARCHES = 4;
const ACCOUNT_SEARCHES = 8;
/** Pages of 100 for each of three kinds of work, plus two searches for repositories. */
const GUEST_ACTIVITY_PAGES = 2;
const ACCOUNT_ACTIVITY_PAGES = 5;
const searchesFor = (account: string) =>
  account === 'guest' ? GUEST_SEARCHES : ACCOUNT_SEARCHES;

/** Runs a request as the current account, and stops it if the account changes meanwhile. */
async function withGitHub<T>(
  signal: AbortSignal,
  run: (client: GitHubClient, signal: AbortSignal) => Promise<T>,
): Promise<T> {
  try {
    const client = new GitHubClient(await getAccess());
    return await run(client, AbortSignal.any([signal, accountSignal()]));
  } catch (error) {
    if (LensError.from(error).code === 'session_expired') await endSession();
    throw error;
  }
}

/** The same question about the same sources is answered, and paid for, once per browser session. */
async function readAnswer(account: string, digest: string) {
  const cached = await readCache(account, `mentor/${digest}`);
  const reply = v.safeParse(MentorReplySchema, cached?.body);
  return reply.success ? reply.output : null;
}

/** Fails when the sources are no longer the ones that the person saw. */
async function sourcesFor(
  client: GitHubClient,
  { subject, digest }: { subject: Subject; digest: string },
  signal: AbortSignal,
) {
  const options = { signal, force: false };
  const found =
    subject.about === 'portfolio'
      ? portfolioSources(
          await loadActivity(client, subject, {
            ...options,
            maxPages: ACCOUNT_ACTIVITY_PAGES,
          }),
        )
      : await (subject.about === 'pull' ? loadReview : loadPlan)(
          client,
          subject,
          options,
        );
  if ((await digestOf(found.sources)) !== digest)
    throw new LensError('sources_changed');
  return found.sources;
}

/** Looks per check. Guests get 60 requests an hour, which their own browsing needs too. */
const GUEST_LOOKS = 10;
const ACCOUNT_LOOKS = 40;
const KEPT_FOR_BROWSING = 20;

function checkNow(signal: AbortSignal, background: boolean) {
  return withGitHub(signal, async (client, signal) => {
    const account = await currentAccount();
    const rate = await rateLimitItem.getValue();
    const left =
      background && rate?.account === account && rate.resetAt > Date.now()
        ? rate.remaining - KEPT_FOR_BROWSING
        : Infinity;
    if (rate && left <= 0) throw new LensError('rate_limited', rate.resetAt);
    await checkWatched(client, account, {
      signal,
      limit: Math.min(left, account === 'guest' ? GUEST_LOOKS : ACCOUNT_LOOKS),
    });
  });
}

const currentAccount = async () => (await getAccess()).account;

/** Keeps no state of its own: the browser can stop this worker at any time. */
export default defineBackground(() => {
  // The browser wakes this worker for its timers, and can lose them when it restarts.
  const plan = async () => schedule(await currentAccount());
  browser.runtime.onStartup.addListener(() => void plan());
  browser.alarms.onAlarm.addListener(({ name }) => {
    void onAlarm(name, currentAccount, () => checkNow(accountSignal(), true));
  });
  // Missing until someone allows messages, and then a listener has to be there at every start.
  const openInbox = (id: string) => {
    void browser.notifications.clear(id);
    void browser.tabs.create({
      url: browser.runtime.getURL('/dashboard.html#/inbox'),
    });
  };
  const listen = () => {
    const { notifications } = browser as Partial<typeof browser>;
    if (notifications && !notifications.onClicked.hasListener(openInbox))
      notifications.onClicked.addListener(openInbox);
  };
  browser.permissions.onAdded.addListener(listen);
  listen();
  void plan();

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
      searchLimit: await searchLimitItem.getValue(),
    }),
    'account.connect': async () => {
      const account = await connect();
      await plan();
      return account;
    },
    'account.disconnect': async () => {
      const result = await disconnect();
      await plan();
      return result;
    },
    'page.load': ({ page, force }, signal) =>
      withGitHub(signal, (client, signal) =>
        loadPage(client, page, { signal, force }),
      ),
    'repository.research': ({ owner, repo, force }, signal) =>
      withGitHub(signal, (client, signal) =>
        research(client, `${owner}/${repo}`, { signal, force }),
      ),
    'discover.search': ({ filters, force }, signal) =>
      withGitHub(signal, (client, signal) =>
        search(client, filters, { signal, force }),
      ),
    'discover.recommend': async ({ force }, signal) => {
      const account = await currentAccount();
      const { profile } = await readLibrary(account);
      if (!hasPreferences(profile)) return null;
      return withGitHub(signal, (client, signal) =>
        recommend(client, profile, searchesFor(account), { signal, force }),
      );
    },
    'issues.search': async ({ filters, force }, signal) => {
      const account = await currentAccount();
      const { profile, saved, issues } = await readLibrary(account);
      const ignored = new Set(
        issues.filter((i) => i.mark === 'ignored').map((i) => i.issue.id),
      );
      return withGitHub(signal, async (client, signal) => {
        const known =
          filters.scope === 'saved'
            ? saved.map((s) => s.repository)
            : filters.scope !== 'recommended'
              ? null
              : hasPreferences(profile)
                ? (
                    await recommend(client, profile, searchesFor(account), {
                      signal,
                      force: false,
                    })
                  ).items.map((item) => item.repository)
                : [];
        if (known?.length === 0 || (filters.scope === 'repo' && !filters.repo))
          return null;
        return searchIssues(client, filters, {
          signal,
          force,
          known,
          profile,
          ignored,
        });
      });
    },
    'issue.load': (issue, signal) =>
      withGitHub(signal, (client, signal) =>
        loadIssue(client, issue, { signal, force: issue.force }),
      ),
    'issue.activity': (issue, signal) =>
      withGitHub(signal, (client, signal) =>
        loadIssueActivity(client, issue, { signal, force: issue.force }),
      ),
    'plan.load': (issue, signal) =>
      withGitHub(signal, (client, signal) =>
        loadPlan(client, issue, { signal, force: issue.force }),
      ),
    'review.load': (pull, signal) =>
      withGitHub(signal, (client, signal) =>
        loadReview(client, pull, { signal, force: pull.force }),
      ),
    'mentor.status': (_, signal) =>
      withGitHub(signal, async (_, signal) =>
        mentorStatus(await getAccess(), signal),
      ),
    'mentor.ask': (target, signal) =>
      withGitHub(signal, async (client, signal) => {
        const access = await getAccess();
        const known = await readAnswer(access.account, target.digest);
        if (known && !target.force) return known;
        const sources = await sourcesFor(client, target, signal);
        const reply = await askMentor(
          access,
          target.subject.about,
          nameSubject(target.subject),
          sources,
          signal,
        );
        if (signal.aborted) throw new LensError('cancelled');
        await writeCache(access.account, `mentor/${target.digest}`, {
          body: reply,
          etag: null,
          nextPage: null,
          lastPage: null,
          fetchedAt: Date.now(),
        });
        return reply;
      }),
    'mentor.kept': async () => readKept(await currentAccount()),
    'mentor.keep': (target, signal) =>
      withGitHub(signal, async (client, signal) => {
        const account = await currentAccount();
        const reply = await readAnswer(account, target.digest);
        if (!reply) throw new LensError('sources_changed');
        const sources = await sourcesFor(client, target, signal);
        await keepAnswer(account, {
          subject: nameSubject(target.subject),
          reply,
          sources,
        });
        return null;
      }),
    'mentor.forget': async ({ subject }) => {
      await forgetAnswers(await currentAccount(), subject);
      return null;
    },
    'discover.suggest': async (_, signal) => {
      const account = await getAccount();
      if (account.status !== 'connected')
        throw new LensError('session_expired');
      return withGitHub(signal, (client, signal) =>
        suggestProfile(client, account.login, { signal, force: false }),
      );
    },
    'activity.load': ({ login, period, force }, signal) =>
      withGitHub(signal, async (client, signal) =>
        loadActivity(
          client,
          { login, period },
          {
            signal,
            force,
            maxPages:
              (await currentAccount()) === 'guest'
                ? GUEST_ACTIVITY_PAGES
                : ACCOUNT_ACTIVITY_PAGES,
          },
        ),
      ),
    'library.get': async () => {
      const account = await currentAccount();
      return {
        ...(await readLibrary(account)),
        elsewhere: await countElsewhere(account),
      };
    },
    'library.save': async ({ repository }) => {
      await saveRepository(await currentAccount(), repository);
      return null;
    },
    'library.remove': async ({ id }) => {
      await removeRepository(await currentAccount(), id);
      return null;
    },
    'library.markIssue': async ({ issue, repository, mark }) => {
      await markIssue(await currentAccount(), { issue, repository }, mark);
      return null;
    },
    'library.saveMilestone': async ({ milestone }) => {
      await saveMilestone(await currentAccount(), milestone);
      return null;
    },
    'library.removeMilestone': async ({ id }) => {
      await removeMilestone(await currentAccount(), id);
      return null;
    },
    'library.setProfile': async ({ profile }) => {
      await saveProfile(await currentAccount(), profile);
      return null;
    },
    'library.importGuest': async () => {
      await importGuest(await currentAccount());
      return null;
    },
    'watch.get': async () => ({
      ...(await readWatching(await currentAccount())),
      nextCheck: await nextCheck(),
      canNotify: await canNotify(),
    }),
    'watch.add': async ({ target }) => {
      const account = await currentAccount();
      await watch(account, target);
      await plan();
      // The first look is what later ones are compared with. Without it, the next one is the first.
      // It goes on when the page is left, or changes until the next one would be missed.
      await withGitHub(AbortSignal.timeout(20_000), (client, signal) =>
        checkWatched(client, account, { signal, limit: 1 }),
      ).catch(() => undefined);
      return null;
    },
    'watch.remove': async ({ key }) => {
      await unwatch(await currentAccount(), key);
      await plan();
      return null;
    },
    'watch.change': async ({ key, change }) => {
      await changeItem(await currentAccount(), key, change);
      await plan();
      return null;
    },
    'watch.check': async (_, signal) => {
      const account = await currentAccount();
      try {
        await checkNow(signal, false);
      } finally {
        await markSeen(account);
      }
      return null;
    },
    'watch.mark': async ({ ids, read }) => {
      await markEvents(await currentAccount(), ids, read);
      return null;
    },
    'watch.clearRead': async () => {
      await clearRead(await currentAccount());
      return null;
    },
    'watch.settings': async ({ settings }) => {
      await setWatchSettings(await currentAccount(), settings);
      await plan();
      return null;
    },
    'watch.deleteAll': async () => {
      await deleteWatching(await currentAccount());
      await stopWatching();
      return null;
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
      await stopWatching();
      return result;
    },
  });
});
