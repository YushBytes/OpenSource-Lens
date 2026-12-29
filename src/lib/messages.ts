import * as v from 'valibot';
import { WatchTarget } from './github/changes';
import { WatchSettings, type Watching } from './watch';
import { browser, type Browser } from 'wxt/browser';
import { LensError, LensErrorSchema } from './errors';
import type { RateLimit } from './github/client';
import {
  Login,
  MilestoneSchema,
  Period,
  type ActivityReport,
} from './github/activity';
import type {
  Recommendations,
  SearchPage,
  Suggestion,
} from './github/discover';
import type { LoadedPage } from './github/load';
import type { Research } from './github/research';
import {
  IssueFiltersSchema,
  type IssueActivity,
  type IssueBrief,
  type IssuePage,
} from './github/issues';
import type { Plan } from './github/plan';
import type { Review } from './github/review';
import { IssueSummary, RepositorySummary } from './github/schemas';
import { FiltersSchema } from './github/search';
import { MARKS, ProfileSchema, type Library } from './library';
import type { KeptAnswer, MentorReply, MentorStatus } from './mentor';
import { GitHubPageSchema, IssueNumber, Name } from './page';
import type { Account } from './session';

/** Everything an extension page can ask the service worker to do. */
const Conversation = { owner: Name, repo: Name, number: IssueNumber };
/** What an AI answer is about. */
const SubjectSchema = v.variant('about', [
  v.object({ about: v.literal('issue'), ...Conversation }),
  v.object({ about: v.literal('pull'), ...Conversation }),
  v.object({ about: v.literal('portfolio'), login: Login, period: Period }),
]);
export type Subject = v.InferOutput<typeof SubjectSchema>;
export const nameSubject = (subject: Subject) =>
  subject.about === 'portfolio'
    ? subject.login
    : `${subject.owner}/${subject.repo}#${String(subject.number)}`;

export const MessageSchema = v.variant('type', [
  v.object({ type: v.literal('account.get') }),
  v.object({ type: v.literal('account.connect') }),
  v.object({ type: v.literal('account.disconnect') }),
  v.object({
    type: v.literal('page.load'),
    page: GitHubPageSchema,
    force: v.boolean(),
  }),
  v.object({
    type: v.literal('repository.research'),
    owner: Name,
    repo: Name,
    force: v.boolean(),
  }),
  v.object({
    type: v.literal('discover.search'),
    filters: FiltersSchema,
    force: v.boolean(),
  }),
  v.object({ type: v.literal('discover.recommend'), force: v.boolean() }),
  v.object({
    type: v.literal('issues.search'),
    filters: IssueFiltersSchema,
    force: v.boolean(),
  }),
  v.object({
    type: v.literal('issue.load'),
    owner: Name,
    repo: Name,
    number: IssueNumber,
    force: v.boolean(),
  }),
  v.object({
    type: v.literal('issue.activity'),
    owner: Name,
    repo: Name,
    number: IssueNumber,
    force: v.boolean(),
  }),
  v.object({
    type: v.literal('plan.load'),
    owner: Name,
    repo: Name,
    number: IssueNumber,
    force: v.boolean(),
  }),
  v.object({
    type: v.literal('review.load'),
    owner: Name,
    repo: Name,
    number: IssueNumber,
    force: v.boolean(),
  }),
  v.object({ type: v.literal('mentor.status') }),
  v.object({
    type: v.literal('mentor.ask'),
    subject: SubjectSchema,
    /** Which sources the person saw and agreed to send. */
    digest: v.pipe(v.string(), v.hexadecimal(), v.length(64)),
    force: v.boolean(),
  }),
  v.object({ type: v.literal('mentor.kept') }),
  v.object({
    type: v.literal('mentor.keep'),
    subject: SubjectSchema,
    digest: v.pipe(v.string(), v.hexadecimal(), v.length(64)),
  }),
  v.object({
    type: v.literal('mentor.forget'),
    subject: v.nullable(v.string()),
  }),
  v.object({ type: v.literal('discover.suggest') }),
  v.object({
    type: v.literal('activity.load'),
    login: Login,
    period: Period,
    force: v.boolean(),
  }),
  v.object({
    type: v.literal('library.saveMilestone'),
    milestone: MilestoneSchema,
  }),
  v.object({ type: v.literal('library.removeMilestone'), id: v.string() }),
  v.object({ type: v.literal('library.get') }),
  v.object({ type: v.literal('library.save'), repository: RepositorySummary }),
  v.object({ type: v.literal('library.remove'), id: v.number() }),
  v.object({
    type: v.literal('library.markIssue'),
    issue: IssueSummary,
    repository: v.string(),
    mark: v.nullable(v.picklist(MARKS)),
  }),
  v.object({
    type: v.literal('library.setProfile'),
    profile: v.nullable(ProfileSchema),
  }),
  v.object({ type: v.literal('library.importGuest') }),
  v.object({ type: v.literal('watch.get') }),
  v.object({ type: v.literal('watch.add'), target: WatchTarget }),
  v.object({ type: v.literal('watch.remove'), key: v.string() }),
  v.object({
    type: v.literal('watch.change'),
    key: v.string(),
    change: v.union([
      v.object({ muted: v.boolean() }),
      v.object({ renew: v.literal(true) }),
    ]),
  }),
  v.object({ type: v.literal('watch.check') }),
  v.object({
    type: v.literal('watch.mark'),
    ids: v.nullable(v.array(v.string())),
    read: v.boolean(),
  }),
  v.object({ type: v.literal('watch.clearRead') }),
  v.object({ type: v.literal('watch.settings'), settings: WatchSettings }),
  v.object({ type: v.literal('watch.deleteAll') }),
  v.object({ type: v.literal('data.usage') }),
  v.object({ type: v.literal('data.clearCache') }),
  v.object({ type: v.literal('data.deleteAll') }),
]);
export type Message = v.InferOutput<typeof MessageSchema>;

export interface Replies {
  'account.get': {
    account: Account;
    rateLimit: RateLimit | null;
    searchLimit: RateLimit | null;
  };
  'account.connect': Account;
  'account.disconnect': { revoked: boolean };
  'page.load': LoadedPage;
  'repository.research': Research;
  'discover.search': SearchPage;
  /** `null` until there are preferences to work from. */
  'discover.recommend': Recommendations | null;
  'discover.suggest': Suggestion;
  /** `null` when the chosen scope has no repositories to search yet. */
  'issues.search': IssuePage | null;
  'issue.load': IssueBrief;
  'issue.activity': IssueActivity;
  'plan.load': Plan;
  'review.load': Review;
  'mentor.status': MentorStatus;
  'mentor.ask': MentorReply;
  'mentor.kept': KeptAnswer[];
  'mentor.keep': null;
  'mentor.forget': null;
  'activity.load': ActivityReport;
  'library.saveMilestone': null;
  'library.removeMilestone': null;
  'library.get': Library & {
    elsewhere: { guest: number; accounts: number };
  };
  'library.save': null;
  'library.remove': null;
  'library.markIssue': null;
  'library.setProfile': null;
  'library.importGuest': null;
  'watch.get': Watching & {
    nextCheck: number | null;
    /** Whether the browser still allows messages. */
    canNotify: boolean;
  };
  'watch.add': null;
  'watch.remove': null;
  'watch.change': null;
  'watch.check': null;
  'watch.mark': null;
  'watch.clearRead': null;
  'watch.settings': null;
  'watch.deleteAll': null;
  'data.usage': { cachedResponses: number };
  'data.clearCache': null;
  'data.deleteAll': { revoked: boolean };
}

export type Handlers = {
  [K in Message['type']]: (
    message: Extract<Message, { type: K }>,
    signal: AbortSignal,
  ) => Promise<Replies[K]>;
};

const ReplySchema = v.variant('ok', [
  v.object({ ok: v.literal(true), data: v.unknown() }),
  v.object({ ok: v.literal(false), error: LensErrorSchema }),
]);

/** Only this extension's own pages may ask. Content scripts and web pages may not. */
export function isTrustedSender(
  sender: Browser.runtime.MessageSender | undefined,
) {
  return (
    sender?.id === browser.runtime.id &&
    sender.url?.startsWith(browser.runtime.getURL('/')) === true
  );
}

/** One port per request, so that closing the page or moving on cancels the work. */
export function serve(handlers: Handlers) {
  browser.runtime.onConnect.addListener((port) => {
    if (!isTrustedSender(port.sender)) {
      port.disconnect();
      return;
    }
    const controller = new AbortController();
    port.onDisconnect.addListener(() => {
      controller.abort();
    });
    port.onMessage.addListener((raw: unknown) => {
      void answer(handlers, raw, controller.signal).then((reply) => {
        if (!controller.signal.aborted) port.postMessage(reply);
      });
    });
  });
}

export async function answer(
  handlers: Handlers,
  raw: unknown,
  signal: AbortSignal,
): Promise<v.InferOutput<typeof ReplySchema>> {
  try {
    const message = v.parse(MessageSchema, raw);
    const handler = handlers[message.type] as (
      message: Message,
      signal: AbortSignal,
    ) => Promise<unknown>;
    return { ok: true, data: await handler(message, signal) };
  } catch (error) {
    return { ok: false, error: LensError.from(error).toJSON() };
  }
}

export async function send<T extends Message>(
  message: T,
  signal?: AbortSignal,
): Promise<Replies[T['type']]> {
  try {
    return await sendOnce(message, signal);
  } catch (error) {
    // The browser may stop an idle service worker just as we connect. Connecting again starts it.
    const lost = error instanceof LensError && error.code === 'internal';
    // Not for these two: a window would open twice, or an answer would be paid for twice.
    const once = ['account.connect', 'mentor.ask'].includes(message.type);
    if (!lost || once) throw error;
    return sendOnce(message, signal);
  }
}

function sendOnce<T extends Message>(message: T, signal?: AbortSignal) {
  return new Promise<Replies[T['type']]>((resolve, reject) => {
    if (signal?.aborted) {
      reject(new LensError('cancelled'));
      return;
    }
    const port = browser.runtime.connect();
    const cancel = () => {
      port.disconnect();
      reject(new LensError('cancelled'));
    };
    signal?.addEventListener('abort', cancel, { once: true });
    port.onDisconnect.addListener(() => {
      signal?.removeEventListener('abort', cancel);
      reject(new LensError('internal'));
    });
    port.onMessage.addListener((raw: unknown) => {
      signal?.removeEventListener('abort', cancel);
      port.disconnect();
      const reply = v.safeParse(ReplySchema, raw);
      if (!reply.success) reject(new LensError('internal'));
      else if (reply.output.ok)
        resolve(reply.output.data as Replies[T['type']]);
      else {
        const { code, retryAt } = reply.output.error;
        reject(new LensError(code, retryAt));
      }
    });
    port.postMessage(message);
  });
}
