import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { browser } from 'wxt/browser';
import { LensError } from '@/lib/errors';
import type { RepositorySummary } from '@/lib/github/schemas';
import type { Milestone } from '@/lib/github/activity';
import { LIBRARY_KEY, type MarkedIssue, type Profile } from '@/lib/library';
import { send, type Replies } from '@/lib/messages';
import { explainError } from './format';
import { TextButton } from './parts';

interface Toast {
  text: string;
  undo?: () => void;
}

interface LibraryControls {
  /** `null` until it has been read. */
  library: Replies['library.get'] | null;
  save: (repository: RepositorySummary) => void;
  remove: (repository: RepositorySummary) => void;
  /** Keeps an issue, hides it from results, or forgets it. Each can be undone from its message. */
  markIssue: (
    entry: Pick<MarkedIssue, 'issue' | 'repository'>,
    mark: MarkedIssue['mark'] | null,
  ) => void;
  saveMilestone: (milestone: Milestone) => Promise<boolean>;
  removeMilestone: (milestone: Milestone) => void;
  setProfile: (profile: Profile | null) => Promise<boolean>;
  importGuest: () => void;
  notify: (toast: Toast) => void;
}

const LibraryContext = createContext<LibraryControls | null>(null);

export function useLibrary() {
  const controls = useContext(LibraryContext);
  if (!controls) throw new Error('LibraryProvider is missing');
  return controls;
}

const TOAST_MS = 6000;

/** Saved repositories and preferences, in step across every open part of the extension. */
export function LibraryProvider({ children }: { children: ReactNode }) {
  const [library, setLibrary] = useState<Replies['library.get'] | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const held = useRef(false);

  useEffect(() => {
    let current = true;
    const refresh = () => {
      send({ type: 'library.get' }).then(
        (next) => {
          if (current) setLibrary(next);
        },
        (reason: unknown) => {
          const { title } = explainError(LensError.from(reason));
          if (current) setToast({ text: title });
        },
      );
    };
    const onChange = (changes: Record<string, unknown>) => {
      const relevant = (key: string) =>
        key === 'session' || key.startsWith(LIBRARY_KEY);
      if (Object.keys(changes).some(relevant)) refresh();
    };
    // Listen before asking, or a change in between would be missed.
    browser.storage.local.onChanged.addListener(onChange);
    browser.storage.session.onChanged.addListener(onChange);
    refresh();
    return () => {
      current = false;
      browser.storage.local.onChanged.removeListener(onChange);
      browser.storage.session.onChanged.removeListener(onChange);
    };
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setInterval(() => {
      if (!held.current) setToast(null);
    }, TOAST_MS);
    return () => {
      clearInterval(timer);
    };
  }, [toast]);

  const run = useCallback(
    async (message: Parameters<typeof send>[0], done?: Toast) => {
      try {
        await send(message);
        if (done) setToast(done);
        return true;
      } catch (reason) {
        const { title, advice } = explainError(LensError.from(reason));
        setToast({ text: `${title}. ${advice}` });
        return false;
      }
    },
    [],
  );

  const controls = useMemo<LibraryControls>(
    () => ({
      library,
      save: (repository) =>
        void run(
          { type: 'library.save', repository },
          { text: `Saved ${repository.full_name}` },
        ),
      remove: (repository) =>
        void run(
          { type: 'library.remove', id: repository.id },
          {
            text: `Removed ${repository.full_name}`,
            undo: () => void run({ type: 'library.save', repository }),
          },
        ),
      markIssue: ({ issue, repository }, mark) => {
        const before =
          library?.issues.find((i) => i.issue.id === issue.id)?.mark ?? null;
        const message = {
          type: 'library.markIssue' as const,
          issue,
          repository,
        };
        void run(
          { ...message, mark },
          {
            text: {
              saved: 'Issue saved',
              ignored: 'Issue hidden from your results',
              null: 'Issue removed from your list',
            }[mark ?? 'null'],
            undo: () => void run({ ...message, mark: before }),
          },
        );
      },
      saveMilestone: (milestone) =>
        run({ type: 'library.saveMilestone', milestone }, { text: 'Goal set' }),
      removeMilestone: (milestone) =>
        void run(
          { type: 'library.removeMilestone', id: milestone.id },
          {
            text: 'Goal removed',
            undo: () => void run({ type: 'library.saveMilestone', milestone }),
          },
        ),
      setProfile: (profile) => run({ type: 'library.setProfile', profile }),
      importGuest: () =>
        void run(
          { type: 'library.importGuest' },
          { text: 'Guest data was copied to this account' },
        ),
      notify: setToast,
    }),
    [library, run],
  );

  return (
    <LibraryContext value={controls}>
      {children}
      {/* Clears the footer of the popup and side panel, which holds the account button. */}
      <div
        role="status"
        className="pointer-events-none fixed inset-x-0 bottom-24 sm:bottom-4 z-50 flex justify-center px-4"
        onMouseEnter={() => (held.current = true)}
        onMouseLeave={() => (held.current = false)}
        onFocus={() => (held.current = true)}
        onBlur={() => (held.current = false)}
      >
        {toast && (
          <div className="pointer-events-auto flex max-w-md animate-enter items-center gap-4 rounded-xl bg-action px-4 py-2.5 text-[13px] text-on-action shadow-float">
            <span className="min-w-0 wrap-break-word">{toast.text}</span>
            {toast.undo && (
              <TextButton
                className="cursor-pointer font-semibold underline underline-offset-[3px]"
                onClick={() => {
                  toast.undo?.();
                  setToast(null);
                }}
              >
                Undo
              </TextButton>
            )}
          </div>
        )}
      </div>
    </LibraryContext>
  );
}
