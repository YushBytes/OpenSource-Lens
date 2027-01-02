import { HAS_SERVICE } from '@/lib/config';
import type { LensError } from '@/lib/errors';

const number = new Intl.NumberFormat();
const compact = new Intl.NumberFormat(undefined, {
  notation: 'compact',
  maximumFractionDigits: 1,
});
const relative = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });
const day = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
const clock = new Intl.DateTimeFormat(undefined, { timeStyle: 'short' });

export const formatCount = (n: number) => number.format(n);
export const formatCompact = (n: number) =>
  n < 10_000 ? number.format(n) : compact.format(n);
export const formatDay = (time: string | number | Date) =>
  day.format(new Date(time));
const month = new Intl.DateTimeFormat(undefined, {
  month: 'long',
  year: 'numeric',
});
export const formatMonth = (time: string | number | Date) =>
  month.format(new Date(time));
export const formatClock = (time: number) => clock.format(new Date(time));

const UNITS = [
  ['year', 365 * 86_400],
  ['month', 30 * 86_400],
  ['week', 7 * 86_400],
  ['day', 86_400],
  ['hour', 3600],
  ['minute', 60],
] as const;

export function formatAgo(time: number, now: number): string {
  const seconds = Math.max(0, (now - time) / 1000);
  for (const [unit, size] of UNITS) {
    if (seconds >= size)
      return relative.format(-Math.floor(seconds / size), unit);
  }
  return 'just now';
}

/** What happened and what to do next, for every failure the user can meet. */
export function explainError(error: Pick<LensError, 'code' | 'retryAt'>): {
  title: string;
  advice: string;
} {
  switch (error.code) {
    case 'offline':
      return {
        title: 'You are offline',
        advice: 'This loads by itself when your connection returns.',
      };
    case 'timeout':
      return {
        title: 'GitHub took too long to answer',
        advice: 'Try again in a moment.',
      };
    case 'network':
      return {
        title: 'GitHub could not be reached',
        advice: 'Check your connection, then try again.',
      };
    case 'rate_limited':
      return {
        title: 'The hourly request limit is used up',
        advice: error.retryAt
          ? `You can load new data after ${formatClock(error.retryAt)}.`
          : 'Try again later.',
      };
    case 'search_limited':
      return {
        title: 'Too many searches in a minute',
        advice: error.retryAt
          ? `GitHub allows more after ${formatClock(error.retryAt)}.${HAS_SERVICE ? ' Connecting GitHub raises the limit.' : ''}`
          : 'Wait a minute, then try again.',
      };
    case 'invalid_search':
      return {
        title: 'GitHub cannot run this search',
        advice: 'Shorten the keywords or remove some filters.',
      };
    case 'library_full':
      return {
        title: 'This list is full',
        advice: 'Remove something you no longer need to make room.',
      };
    case 'not_found':
      return {
        title: 'No public data for this page',
        advice:
          'It may be private, moved or deleted. OpenSource Lens reads public data only.',
      };
    case 'forbidden':
      return {
        title: 'GitHub does not allow access to this page',
        advice: 'The owner or GitHub has restricted it.',
      };
    case 'session_expired':
      return {
        title: 'Your GitHub session has ended',
        advice: 'Connect again, or continue as a guest.',
      };
    case 'service_unavailable':
      return {
        title: 'The sign-in service could not be reached',
        advice: 'You can keep using OpenSource Lens as a guest.',
      };
    case 'cancelled':
      return {
        title: 'Sign-in was not completed',
        advice: 'Nothing was connected. You can try again at any time.',
      };
    case 'sign_in_failed':
      return {
        title: 'GitHub sign-in did not work',
        advice: 'Nothing was connected. Try again in a moment.',
      };
    case 'ai_off':
      return {
        title: 'AI is not available',
        advice: 'Everything else on this page works without it.',
      };
    case 'ai_limited':
      return {
        title: 'The limit for AI requests is reached',
        advice: error.retryAt
          ? `It protects this service from unexpected cost. You can ask again after ${formatDay(error.retryAt)}, ${formatClock(error.retryAt)}.`
          : 'Try again tomorrow.',
      };
    case 'ai_busy':
      return {
        title: 'The AI is busy',
        advice: 'Wait a few seconds, then try again.',
      };
    case 'ai_refused':
      return {
        title: 'The AI declined to answer',
        advice: 'The sources on this page are still there to read.',
      };
    case 'ai_timeout':
      return {
        title: 'The AI took too long',
        advice: 'Try again. The sources on this page are still there to read.',
      };
    case 'ai_failed':
      return {
        title: 'The AI gave no usable answer',
        advice: 'Try again. The sources on this page are still there to read.',
      };
    case 'sources_changed':
      return {
        title: 'The sources have changed',
        advice: 'Refresh the page to see them, then try again.',
      };
    case 'invalid_response':
      return {
        title: 'GitHub sent data this version cannot read',
        advice: 'Try again. If it continues, please report it.',
      };
    case 'internal':
      return {
        title: 'Something went wrong in the extension',
        advice: 'Try again. If it continues, please report it.',
      };
  }
}
