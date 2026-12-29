import { CircleHelp, MessageSquareQuote, TriangleAlert } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { LensError } from '@/lib/errors';
import {
  activityGap,
  type IssueActivity as Activity,
  type LinkedPull,
} from '@/lib/github/issues';
import type { IssueSummary } from '@/lib/github/schemas';
import { send } from '@/lib/messages';
import { explainError, formatCount } from '../format';
import { repositoryOf } from '../PageDetails';
import { Ago, TextButton, TextLink } from '../parts';

export const countPulls = (pulls: LinkedPull[], state: LinkedPull['state']) =>
  pulls.filter((p) => p.state === state).length;

/** The latest possible offer: who, when, the sentence that reads as one, and where it is. */
export function OfferText({ activity }: { activity: Activity }) {
  const { offer, offered } = activity;
  if (!offer) return null;
  return (
    <>
      {offer.login} may have offered to work on it <Ago time={offer.at} />
      {offered > 1 &&
        `, and ${formatCount(offered - 1)} other ${offered === 2 ? 'person' : 'people'} before`}
      <span className="block wrap-anywhere text-muted">
        “{offer.text}” <TextLink href={offer.url}>Read the comment</TextLink>
      </span>
    </>
  );
}

/** A pull request, with its repository when that is not the issue's own. */
export function PullLink({
  pull,
  repository,
}: {
  pull: LinkedPull;
  repository: string;
}) {
  const home = repositoryOf(pull.url);
  return (
    <>
      <TextLink href={pull.url}>{pull.title}</TextLink>
      {home.toLowerCase() !== repository.toLowerCase() && ` in ${home}`},{' '}
      {pull.state}
    </>
  );
}

type Check =
  | { status: 'idle' }
  | { status: 'checking' }
  | { status: 'error'; error: LensError };

/**
 * What the conversation of a listed issue shows. A list never asks GitHub for this by itself: it
 * shows what was read before, and asks for one issue when the person wants to know.
 */
export function IssueActivityLine({
  issue,
  repository,
  known,
}: {
  issue: IssueSummary;
  repository: string;
  known: Activity | null;
}) {
  const [found, setFound] = useState<Activity | null>(null);
  const [check, setCheck] = useState<Check>({ status: 'idle' });
  const running = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      running.current?.abort();
    },
    [],
  );
  const activity =
    found && found.fetchedAt >= (known?.fetchedAt ?? 0) ? found : known;
  const checking = check.status === 'checking';

  const start = async () => {
    const controller = new AbortController();
    running.current = controller;
    setCheck({ status: 'checking' });
    const [owner = '', repo = ''] = repository.split('/');
    try {
      const next = await send(
        {
          type: 'issue.activity',
          owner,
          repo,
          number: issue.number,
          force: activity !== null,
        },
        controller.signal,
      );
      setFound(next);
      setCheck({ status: 'idle' });
    } catch (reason) {
      const error = LensError.from(reason);
      setCheck(
        error.code === 'cancelled'
          ? { status: 'idle' }
          : { status: 'error', error },
      );
    }
  };

  const gap = activity && activityGap(activity, issue);
  const open = activity ? countPulls(activity.pulls, 'open') : 0;
  const merged = activity ? countPulls(activity.pulls, 'merged') : 0;
  const signs = open + merged > 0 || !!activity?.offer;
  const Icon = signs
    ? TriangleAlert
    : gap || !activity
      ? CircleHelp
      : MessageSquareQuote;
  return (
    <div className="mt-3 flex items-start gap-2 text-xs leading-relaxed">
      <Icon aria-hidden="true" className="mt-0.75 size-3.25 shrink-0" />
      <div className="min-w-0 flex-1">
        <div aria-live="polite">
          {checking ? (
            <p>Checking comments and linked pull requests</p>
          ) : check.status === 'error' ? (
            <p>
              Could not check: {explainError(check.error).title.toLowerCase()}.{' '}
              {explainError(check.error).advice}
            </p>
          ) : null}
          {activity ? (
            <>
              {open + merged > 0 && (
                <ul>
                  {activity.pulls
                    .filter((p) => p.state !== 'closed')
                    .slice(0, 2)
                    .map((pull) => (
                      <li key={pull.url} className="wrap-anywhere">
                        Mentioned by{' '}
                        <PullLink pull={pull} repository={repository} />
                      </li>
                    ))}
                  {open + merged > 2 && (
                    <li>and {formatCount(open + merged - 2)} more</li>
                  )}
                </ul>
              )}
              <OfferText activity={activity} />
              {!signs && (
                <p>
                  No offer or active pull request found in{' '}
                  {activity.events === 1
                    ? 'the 1 event'
                    : `the ${formatCount(activity.events)} events`}{' '}
                  that were read
                </p>
              )}
              {gap && <p>{gap}</p>}
            </>
          ) : (
            check.status === 'idle' && (
              <p className="text-muted">
                Comments and linked pull requests are not checked yet
              </p>
            )
          )}
        </div>
        <p className="text-muted">
          {activity && !checking && (
            <>
              Checked <Ago time={activity.fetchedAt} />.{' '}
            </>
          )}
          <TextButton
            aria-label={`${checking ? 'Cancel the check of' : activity ? 'Check again:' : 'Check activity:'} ${issue.title}`}
            onClick={() => {
              if (checking) running.current?.abort();
              else void start();
            }}
          >
            {checking ? 'Cancel' : activity ? 'Check again' : 'Check activity'}
          </TextButton>
        </p>
      </div>
    </div>
  );
}
