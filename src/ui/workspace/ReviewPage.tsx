import { useState } from 'react';
import {
  readPatch,
  reviewQuestions,
  type Check,
  type FileChange,
  type FileKind,
  type Review,
} from '@/lib/github/review';
import type { Source } from '@/lib/github/plan';
import type { Citation } from '@/lib/mentor';
import { parseGitHubUrl } from '@/lib/page';
import { explainError, formatCount } from '../format';
import { navigate, useRequest } from '../hooks';
import {
  Ago,
  Button,
  ErrorNotice,
  Fact,
  Facts,
  FIELD,
  LinkButton,
  Loading,
  Notice,
  Panel,
  Proportions,
  Section,
  TextButton,
  TextLink,
  Unavailable,
} from '../parts';
import { PageHeading, repositoryOf } from '../PageDetails';
import { WatchButton } from '../WatchButton';
import { researchPath, reviewPath } from './address';
import {
  Draft,
  Mentor,
  useMarked,
  useReveal,
  type Marked,
  type Target,
} from './mentor';

/** Accepts a full address or `owner/name#1`. */
export function parsePull(text: string): Target | null {
  const short = /^\s*([\w.-]+\/[\w.-]+)#(\d{1,10})\s*$/.exec(text);
  const page = parseGitHubUrl(
    short
      ? `https://github.com/${short[1] ?? ''}/pull/${short[2] ?? ''}`
      : text.trim(),
  );
  return page && page !== 'unsupported' && page.kind === 'pull'
    ? { owner: page.owner, repo: page.repo, number: page.number }
    : null;
}

export function ReviewPage({ scope, query }: { scope: string; query: string }) {
  const params = new URLSearchParams(query);
  const target = parsePull(
    `${params.get('name') ?? ''}#${params.get('number') ?? ''}`,
  );
  return target ? (
    <Loaded key={scope + query} scope={scope} target={target} />
  ) : (
    <Choose />
  );
}

function Choose() {
  const [text, setText] = useState('');
  const [invalid, setInvalid] = useState(false);
  return (
    <Panel className="max-w-xl p-5">
      <h2 className="text-base font-semibold">Choose a pull request</h2>
      <p className="mt-1 text-[13px] leading-relaxed text-pretty text-muted">
        See what a change touches, how it was checked and what to think about
        before you review it.
      </p>
      <form
        className="mt-4 flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          const pull = parsePull(text);
          setInvalid(!pull);
          if (pull)
            navigate(reviewPath(`${pull.owner}/${pull.repo}`, pull.number));
        }}
      >
        <input
          aria-label="Pull request"
          aria-invalid={invalid}
          placeholder="owner/name#1 or a GitHub address"
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setInvalid(false);
          }}
          className={`${FIELD} min-h-10 px-3`}
        />
        <Button type="submit" look="primary" size="md">
          Review
        </Button>
      </form>
      {invalid && (
        <p role="alert" className="mt-1.5 text-xs">
          Write it like octocat/hello-world#1, or paste its address.
        </p>
      )}
    </Panel>
  );
}

function Loaded({ scope, target }: { scope: string; target: Target }) {
  const { state, refresh } = useRequest<{
    type: 'review.load';
    owner: string;
    repo: string;
    number: number;
    force: boolean;
  }>({ type: 'review.load', ...target }, scope);
  if (state.status === 'loading') {
    return (
      <Panel>
        <Loading label="Reading the pull request" rows={6} />
      </Panel>
    );
  }
  if (state.status === 'error') {
    return (
      <Panel className="space-y-3 p-5">
        <h2 className="text-base font-semibold wrap-anywhere">
          {target.owner}/{target.repo} #{target.number}
        </h2>
        <ErrorNotice error={state.error} />
        {state.error.code !== 'not_found' && (
          <Button onClick={refresh}>Try again</Button>
        )}
      </Panel>
    );
  }
  return (
    <Workbench
      key={state.value.digest}
      review={state.value}
      target={target}
      refreshing={state.refreshing}
      onRefresh={refresh}
    />
  );
}

function Workbench({
  review,
  target,
  refreshing,
  onRefresh,
}: {
  review: Review;
  target: Target;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const { pull } = review;
  const [marked, show] = useMarked();
  const [notes, setNotes] = useState(() => draftNotes(review));
  const markedTitle = marked && review.sources[marked.source - 1]?.title;
  const repository = repositoryOf(pull.html_url);
  return (
    <div className="space-y-4">
      {review.stale && (
        <Notice title="Showing a saved copy">
          {explainError(review.stale).title}.{' '}
          {explainError(review.stale).advice}
        </Notice>
      )}
      <Panel>
        <PageHeading data={{ kind: 'pull', pull }}>
          <div className="mt-3.5 flex flex-wrap items-center gap-2">
            <LinkButton
              href={`${pull.html_url}/files`}
              target="_blank"
              rel="noreferrer"
            >
              Review on GitHub
            </LinkButton>
            <WatchButton
              target={{
                kind: 'pull',
                name: repository,
                number: pull.number,
                title: pull.title,
              }}
            />
            <LinkButton look="quiet" href={`#${researchPath(repository)}`}>
              Research the repository
            </LinkButton>
            <p className="ml-auto text-xs text-muted">
              Read from GitHub <Ago time={review.fetchedAt} />.{' '}
              <TextButton onClick={onRefresh} disabled={refreshing}>
                {refreshing ? 'Refreshing' : 'Refresh'}
              </TextButton>
            </p>
          </div>
        </PageHeading>
      </Panel>
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[2fr_3fr]">
        <div className="@container min-w-0 space-y-4">
          <Overview review={review} />
          <Status review={review} />
          <Questions review={review} />
          <Draft title="Your notes" value={notes} onChange={setNotes} />
          <Mentor
            subject={{ about: 'pull', ...target }}
            sources={review.sources}
            omitted={review.omitted}
            digest={review.digest}
            labelOf={nameLines}
            onShow={show}
            onUseDraft={setNotes}
          />
        </div>
        <div className="min-w-0 space-y-4">
          <Description
            pull={pull}
            source={review.sources[0]}
            marked={marked?.source === 1 ? marked : null}
          />
          <Files
            review={review}
            marked={marked}
            markedPath={markedTitle ?? null}
            onNote={(path) => {
              setNotes((text) => `${text.trimEnd()}\n\n${path}: `);
            }}
          />
          <Commits review={review} />
        </div>
      </div>
    </div>
  );
}

const KIND_NAMES: Record<FileKind, string> = {
  code: 'Code',
  tests: 'Tests',
  dependencies: 'Dependencies',
  automation: 'Automation',
  docs: 'Documentation',
  media: 'Images and media',
  generated: 'Generated',
};
const ORDER = Object.keys(KIND_NAMES) as FileKind[];

function Overview({ review: { pull, files, linked } }: { review: Review }) {
  const list = typeof files === 'string' ? [] : files;
  const sizes = ORDER.map((kind): [string, number] => [
    KIND_NAMES[kind],
    list
      .filter((f) => f.kind === kind)
      .reduce((sum, f) => sum + f.additions + f.deletions, 0),
  ]).filter(([, size]) => size > 0);
  return (
    <Section title="What it touches">
      <p className="mb-3 text-[13px] tabular-nums">
        {formatCount(pull.additions)} lines added and{' '}
        {formatCount(pull.deletions)} removed in{' '}
        {pull.changed_files === 1
          ? '1 file'
          : `${formatCount(pull.changed_files)} files`}
      </p>
      {sizes.length > 0 && <Proportions parts={sizes} />}
      {list.length > 0 && list.length < pull.changed_files && (
        <p className="mt-2 text-xs text-muted">
          The share covers the first {formatCount(list.length)} files.
        </p>
      )}
      <div className="mt-3">
        <Facts>
          <Fact label="Closes">
            {linked.length === 0
              ? 'Names no issue'
              : linked.map(({ name, url }) => (
                  <span key={url} className="ml-2">
                    <TextLink href={url}>{name}</TextLink>
                  </span>
                ))}
          </Fact>
          <Fact label="Into">{pull.base.ref}</Fact>
          <Fact label="Commits">{formatCount(pull.commits)}</Fact>
          <Fact label="Comments">
            {formatCount(pull.comments + pull.review_comments)}
          </Fact>
        </Facts>
      </div>
    </Section>
  );
}

function Status({ review }: { review: Review }) {
  const { pull, checks, verdicts } = review;
  return (
    <Section title="Checks and reviews">
      <div className="space-y-4 text-[13px] leading-relaxed">
        <div>
          <h3 className="font-medium">Checks on the newest commit</h3>
          <Checks checks={checks} url={`${pull.html_url}/checks`} />
        </div>
        <div>
          <h3 className="font-medium">Reviews</h3>
          {verdicts === 'unavailable' ? (
            <p>
              <Unavailable />
            </p>
          ) : verdicts === 'none' ? (
            <p className="text-muted">Nobody else has reviewed it.</p>
          ) : (
            <ul>
              {verdicts.map((v) => (
                <li key={v.login} className="wrap-anywhere">
                  <TextLink href={v.url}>{v.login}</TextLink>{' '}
                  {v.state === 'changes requested'
                    ? 'asked for changes'
                    : v.state === 'dismissed'
                      ? 'gave a review that was dismissed'
                      : v.state}
                  <span className="text-muted">
                    {v.from === 'bot'
                      ? ', a bot'
                      : v.from === 'outside'
                        ? ', not listed as a member'
                        : ''}
                    {v.current ? '' : ', on an earlier commit'}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {pull.requested_reviewers.length > 0 && (
            <p className="text-muted">
              Asked to review:{' '}
              {pull.requested_reviewers.map((r) => r.login).join(', ')}
            </p>
          )}
        </div>
        {pull.state === 'open' && (
          <div>
            <h3 className="font-medium">Merging</h3>
            <p className="text-muted">
              {pull.mergeable === null
                ? 'GitHub has not said whether it conflicts with the target branch.'
                : pull.mergeable
                  ? 'No conflict with the target branch.'
                  : 'It conflicts with the target branch.'}{' '}
              The project can have more rules than GitHub shows here.
            </p>
          </div>
        )}
      </div>
    </Section>
  );
}

const RESULT_NAMES: Record<Check['result'], string> = {
  failed: 'did not pass',
  waiting: 'not finished',
  passed: 'passed',
  skipped: 'skipped',
};

function Checks({ checks, url }: { checks: Review['checks']; url: string }) {
  if (checks === 'unavailable') {
    return (
      <p>
        <Unavailable />.{' '}
        <TextLink href={url}>See the checks on GitHub</TextLink>
      </p>
    );
  }
  if (checks === 'none')
    return (
      <p className="text-muted">GitHub lists none. It deletes old results.</p>
    );
  const { list, total } = checks;
  const count = (result: Check['result']) =>
    list.filter((c) => c.result === result).length;
  const open = list.filter(
    (c) => c.result === 'failed' || c.result === 'waiting',
  );
  return (
    <>
      <p className="tabular-nums">
        {(Object.keys(RESULT_NAMES) as Check['result'][])
          .filter((result) => count(result) > 0)
          .map((result) => `${String(count(result))} ${RESULT_NAMES[result]}`)
          .join(', ')}
        {list.length < total && (
          <span className="text-muted">
            {' '}
            of the {list.length} read, {total} in all
          </span>
        )}
      </p>
      {open.length > 0 && (
        <ul className="mt-1 text-xs wrap-anywhere text-muted">
          {open.slice(0, 8).map((check, index) => (
            <li key={index}>
              {check.url ? (
                <TextLink href={check.url}>{check.name}</TextLink>
              ) : (
                check.name
              )}
              : {RESULT_NAMES[check.result]}
            </li>
          ))}
          {open.length > 8 && <li>And {open.length - 8} more</li>}
        </ul>
      )}
    </>
  );
}

function Questions({ review }: { review: Review }) {
  return (
    <Section title="Questions for the review">
      <ul className="space-y-3 text-[13px] leading-relaxed">
        {reviewQuestions(review).map(({ ask, known }) => (
          <li key={ask}>
            <p className="font-medium">{ask}</p>
            <p className="wrap-anywhere text-muted">{known}</p>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs text-muted">
        Taken from file names and numbers. Nothing here judges the change.
      </p>
    </Section>
  );
}

const draftNotes = (review: Review) =>
  `Review of “${review.pull.title}”\n\n${reviewQuestions(review)
    .map(({ ask }) => `- [ ] ${ask}`)
    .join('\n')}\n`;

function Description({
  pull,
  source,
  marked,
}: {
  pull: Review['pull'];
  source: Source | undefined;
  marked: Marked | null;
}) {
  const details = useReveal(marked);
  const lines = source?.text.split('\n') ?? [];
  return (
    <Section title="Description">
      {pull.body?.trim() ? (
        <details ref={details} className="text-[13px]">
          <summary className="cursor-pointer text-muted">
            {lines.length} lines, shown as text
          </summary>
          <div
            tabIndex={0}
            role="region"
            aria-label="Description"
            className="mt-2.5 max-h-96 overflow-y-auto leading-relaxed wrap-anywhere whitespace-pre-wrap"
          >
            {lines.map((text, index) => {
              const on =
                marked && index + 1 >= marked.first && index < marked.last;
              return (
                <div key={index}>
                  {on ? (
                    <mark className="bg-ink/10 text-ink">{text || ' '}</mark>
                  ) : (
                    text || ' '
                  )}
                </div>
              );
            })}
          </div>
        </details>
      ) : (
        <p className="text-[13px] text-muted">The author wrote none.</p>
      )}
    </Section>
  );
}

function Files({
  review: { files, pull },
  marked,
  markedPath,
  onNote,
}: {
  review: Review;
  marked: Marked | null;
  markedPath: string | null;
  onNote: (path: string) => void;
}) {
  if (typeof files === 'string') {
    return (
      <Section title="Changed files">
        <p className="text-[13px]">
          <Unavailable />.{' '}
          <TextLink href={`${pull.html_url}/files`}>
            See the files on GitHub
          </TextLink>
        </p>
      </Section>
    );
  }
  const missing = pull.changed_files - files.length;
  return (
    <Section title="Changed files">
      <div className="space-y-4">
        {ORDER.map(
          (kind) => [kind, files.filter((f) => f.kind === kind)] as const,
        )
          .filter(([, list]) => list.length > 0)
          .map(([kind, list]) => (
            <div key={kind}>
              <h3 className="text-[13px] font-medium">
                {KIND_NAMES[kind]}{' '}
                <span className="font-normal text-muted">{list.length}</span>
              </h3>
              <div className="mt-1 divide-y divide-line border-y border-line">
                {list.map((file) => (
                  <File
                    key={file.path}
                    file={file}
                    marked={
                      marked && marked.source > 1 && markedPath === file.path
                        ? marked
                        : null
                    }
                    onNote={onNote}
                  />
                ))}
              </div>
            </div>
          ))}
      </div>
      {missing > 0 && (
        <p className="mt-3 text-xs text-muted">
          {formatCount(missing)} more files are not loaded.{' '}
          <TextLink href={`${pull.html_url}/files`}>
            See all of them on GitHub
          </TextLink>
        </p>
      )}
    </Section>
  );
}

function File({
  file,
  marked,
  onNote,
}: {
  file: FileChange;
  marked: Marked | null;
  onNote: (path: string) => void;
}) {
  const details = useReveal(marked);
  // Hundreds of closed files should not put their lines on the page.
  const [open, setOpen] = useState(false);
  return (
    <details
      ref={details}
      className="text-[13px]"
      onToggle={(event) => {
        setOpen(event.currentTarget.open);
      }}
    >
      <summary className="cursor-pointer py-2.5 wrap-anywhere">
        <span className="font-mono text-xs">{file.path}</span>{' '}
        <span className="text-xs text-muted tabular-nums">
          {file.status === 'modified' ? '' : `${file.status}, `}+
          {file.additions} −{file.deletions}
        </span>
      </summary>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pb-2 text-xs">
        <TextLink href={file.url}>Open on GitHub</TextLink>
        <TextButton
          onClick={() => {
            onNote(file.path);
          }}
        >
          Add to my notes
        </TextButton>
        {file.from && (
          <span className="wrap-anywhere text-muted">
            Moved from {file.from}
          </span>
        )}
      </div>
      {(open || marked) && <Diff file={file} marked={marked} />}
    </details>
  );
}

const LINE_LOOK = {
  added: 'bg-mint/25',
  removed: 'bg-rose/25',
  same: '',
  note: 'text-muted',
};
const SIGN = { added: '+', removed: '−', same: ' ', note: ' ' };

function Diff({ file, marked }: { file: FileChange; marked: Marked | null }) {
  if (!file.patch) {
    return (
      <p className="pb-3 text-xs text-muted">
        {file.additions + file.deletions > 0
          ? 'This change is too large to show here.'
          : file.from
            ? 'Its content did not change.'
            : 'GitHub shows no text for it. It may be binary or empty.'}
      </p>
    );
  }
  return (
    <>
      <div
        tabIndex={0}
        role="region"
        aria-label={`Changes in ${file.path}`}
        className="mb-3 max-h-128 overflow-y-auto rounded-control bg-sunken py-2 font-mono text-xs leading-relaxed shadow-field"
      >
        {readPatch(file.patch).map((line, index) => {
          const on = marked && index + 1 >= marked.first && index < marked.last;
          const text = line.text || ' ';
          return (
            <div
              key={index}
              className={`flex gap-2 px-2 ${on ? 'shadow-[inset_3px_0_var(--color-ink)]' : ''} ${LINE_LOOK[line.kind]}`}
            >
              <span
                aria-hidden="true"
                className="w-8 shrink-0 text-right tabular-nums opacity-80 select-none"
              >
                {line.after ?? line.before ?? ''}
              </span>
              <span className="w-2 shrink-0 select-none">
                {SIGN[line.kind]}
              </span>
              <span className="min-w-0 flex-1 wrap-anywhere whitespace-pre-wrap">
                {on ? (
                  <mark className="bg-transparent text-ink">{text}</mark>
                ) : (
                  text
                )}
              </span>
            </div>
          );
        })}
      </div>
      {!file.complete && (
        <p className="pb-3 text-xs text-muted">
          Only the first part is shown.{' '}
          <TextLink href={file.url}>See the rest on GitHub</TextLink>
        </p>
      )}
    </>
  );
}

/** Citations count the lines of the diff. People know the lines of the file. */
function nameLines({ source, first }: Citation, { title, text }: Source) {
  if (source === 1) return `Description, line ${String(first)}`;
  const line = readPatch(text)
    .slice(first - 1)
    .find((l) => l.kind !== 'note');
  if (!line) return title;
  return line.after === null
    ? `${title}, old line ${String(line.before)}`
    : `${title}, line ${String(line.after)}`;
}

function Commits({ review: { commits, pull } }: { review: Review }) {
  if (typeof commits === 'string') {
    return (
      <Section title="Commits">
        <p className="text-[13px]">
          <Unavailable />
        </p>
      </Section>
    );
  }
  return (
    <Section title="Commits">
      <ul className="space-y-1 text-[13px] wrap-anywhere">
        {commits.slice(0, 20).map(({ title, url }) => (
          <li key={url}>
            <TextLink href={url}>{title || 'No message'}</TextLink>
          </li>
        ))}
      </ul>
      {pull.commits > 20 && (
        <p className="mt-2 text-xs text-muted">
          The first {Math.min(20, commits.length)} of {pull.commits}.{' '}
          <TextLink href={`${pull.html_url}/commits`}>See all</TextLink>
        </p>
      )}
    </Section>
  );
}
