import * as v from 'valibot';
import { browser } from 'wxt/browser';
import { LensError } from './errors';
import { MilestoneSchema, type Milestone } from './github/activity';
import { Language, Topic } from './github/search';
import { IssueSummary, RepositorySummary } from './github/schemas';
import { CATEGORIES, type Category } from './topics';

/**
 * What a person chose to keep: saved repositories and preferences. It stays on disk until they
 * delete it, separately for each account. Only the service worker writes it, so changes made in
 * two places at once cannot overwrite each other.
 */
export const LIBRARY_KEY = 'library:v1:';
export const MAX_SAVED = 500;

export const LEVELS = {
  new: 'New to open source',
  some: 'Some contributions',
  experienced: 'Experienced contributor',
} as const;
export type Level = keyof typeof LEVELS;

export const GOALS = {
  first: 'Make a first contribution',
  help: 'Help where maintainers ask',
  active: 'Join a very active project',
  small: 'Support a smaller project',
} as const;
export type Goal = keyof typeof GOALS;

const keys = <T extends object>(object: T) =>
  Object.keys(object) as [keyof T & string, ...(keyof T & string)[]];

export const ProfileSchema = v.object({
  languages: v.pipe(v.array(Language), v.maxLength(5)),
  topics: v.pipe(v.array(Topic), v.maxLength(15)),
  level: v.picklist(keys(LEVELS)),
  categories: v.array(v.picklist(keys(CATEGORIES))),
  goals: v.array(v.picklist(keys(GOALS))),
});
export type Profile = {
  languages: string[];
  topics: string[];
  level: Level;
  categories: Category[];
  goals: Goal[];
};
export const EMPTY_PROFILE: Profile = {
  languages: [],
  topics: [],
  level: 'some',
  categories: [],
  goals: [],
};

const SavedSchema = v.object({
  repository: RepositorySummary,
  savedAt: v.number(),
});
export type SavedRepository = v.InferOutput<typeof SavedSchema>;

export const MARKS = ['saved', 'ignored'] as const;
const MarkedIssueSchema = v.object({
  issue: IssueSummary,
  /** `owner/name` */
  repository: v.string(),
  mark: v.picklist(MARKS),
  markedAt: v.number(),
});
export type MarkedIssue = v.InferOutput<typeof MarkedIssueSchema>;

export interface Library {
  /** Newest first. */
  saved: SavedRepository[];
  /** Issues kept for later or hidden from results, newest first. */
  issues: MarkedIssue[];
  /** What someone wants to reach, newest first. */
  milestones: Milestone[];
  profile: Profile | null;
}

/** One damaged entry must not hide the rest of the collection. */
const readEach = <S extends v.GenericSchema>(schema: S, items: unknown[]) =>
  items.flatMap((item): v.InferOutput<S>[] => {
    const entry = v.safeParse(schema, item);
    return entry.success ? [entry.output] : [];
  });

export async function readLibrary(account: string): Promise<Library> {
  const key = LIBRARY_KEY + account;
  const stored = v.safeParse(
    v.object({
      saved: v.array(v.unknown()),
      issues: v.optional(v.array(v.unknown()), []),
      milestones: v.optional(v.array(v.unknown()), []),
      profile: v.unknown(),
    }),
    (await browser.storage.local.get(key))[key],
  );
  if (!stored.success)
    return { saved: [], issues: [], milestones: [], profile: null };
  const profile = v.safeParse(ProfileSchema, stored.output.profile);
  return {
    saved: readEach(SavedSchema, stored.output.saved),
    issues: readEach(MarkedIssueSchema, stored.output.issues),
    milestones: readEach(MilestoneSchema, stored.output.milestones),
    profile: profile.success ? profile.output : null,
  };
}

/** Repositories saved under other accounts on this device, so they never seem to be lost. */
export async function countElsewhere(account: string) {
  const all = await browser.storage.local.get(null);
  const others = Object.keys(all).filter(
    (key) => key.startsWith(LIBRARY_KEY) && key !== LIBRARY_KEY + account,
  );
  const libraries = await Promise.all(
    others.map((key) => readLibrary(key.slice(LIBRARY_KEY.length))),
  );
  const count = (guest: boolean) =>
    others.reduce(
      (sum, key, index) =>
        (key === `${LIBRARY_KEY}guest`) === guest
          ? sum + (libraries[index]?.saved.length ?? 0)
          : sum,
      0,
    );
  return { guest: count(true), accounts: count(false) };
}

let writing: Promise<unknown> = Promise.resolve();

function update(account: string, change: (library: Library) => Library) {
  const next = writing.then(async () => {
    const library = change(await readLibrary(account));
    const key = LIBRARY_KEY + account;
    const empty =
      library.saved.length +
        library.issues.length +
        library.milestones.length ===
        0 && library.profile === null;
    if (empty) {
      await browser.storage.local.remove(key);
    } else {
      await browser.storage.local.set({ [key]: library });
    }
  });
  writing = next.catch(() => undefined);
  return next;
}

export const saveProfile = (account: string, profile: Profile | null) =>
  update(account, (library) => ({ ...library, profile }));

export const saveRepository = (
  account: string,
  repository: v.InferOutput<typeof RepositorySummary>,
  savedAt = Date.now(),
) =>
  update(account, ({ saved, ...library }) => {
    // GitHub's ID survives renames and transfers, so it is what identifies a duplicate.
    const others = saved.filter((s) => s.repository.id !== repository.id);
    if (others.length >= MAX_SAVED) throw new LensError('library_full');
    return {
      ...library,
      saved: [{ repository, savedAt }, ...others].sort(
        (a, b) => b.savedAt - a.savedAt,
      ),
    };
  });

export const removeRepository = (account: string, id: number) =>
  update(account, ({ saved, ...library }) => ({
    ...library,
    saved: saved.filter((s) => s.repository.id !== id),
  }));

/** Saves or hides an issue. `null` forgets it. */
export const markIssue = (
  account: string,
  entry: Pick<MarkedIssue, 'issue' | 'repository'>,
  mark: MarkedIssue['mark'] | null,
  markedAt = Date.now(),
) =>
  update(account, ({ issues, ...library }) => {
    const others = issues.filter((i) => i.issue.id !== entry.issue.id);
    const alike = others.filter((i) => i.mark === mark);
    if (mark === 'saved' && alike.length >= MAX_SAVED)
      throw new LensError('library_full');
    // Hiding never fails: the oldest hidden issue makes room.
    const dropped = alike.length >= MAX_SAVED ? alike.at(-1) : null;
    return {
      ...library,
      issues: [
        ...(mark ? [{ ...entry, mark, markedAt }] : []),
        ...others.filter((i) => i !== dropped),
      ],
    };
  });

export const MAX_MILESTONES = 20;

/** Adds a goal, or puts one back that was removed. */
export const saveMilestone = (account: string, milestone: Milestone) =>
  update(account, ({ milestones, ...library }) => {
    const others = milestones.filter((m) => m.id !== milestone.id);
    if (others.length >= MAX_MILESTONES) throw new LensError('library_full');
    return { ...library, milestones: [milestone, ...others] };
  });

export const removeMilestone = (account: string, id: string) =>
  update(account, ({ milestones, ...library }) => ({
    ...library,
    milestones: milestones.filter((m) => m.id !== id),
  }));

/** Copies what was saved as a guest. Nothing already in the account is replaced. */
export async function importGuest(account: string) {
  const guest = await readLibrary('guest');
  await update(account, ({ saved, issues, milestones, profile }) => {
    const known = new Set(saved.map((s) => s.repository.id));
    const marked = new Set(issues.map((i) => i.issue.id));
    const added = guest.saved.filter((s) => !known.has(s.repository.id));
    return {
      profile: profile ?? guest.profile,
      milestones: [
        ...milestones,
        ...guest.milestones.filter(
          (m) => !milestones.some((own) => own.id === m.id),
        ),
      ].slice(0, MAX_MILESTONES),
      issues: [
        ...issues,
        ...guest.issues.filter((i) => !marked.has(i.issue.id)),
      ].slice(0, 2 * MAX_SAVED),
      saved: [...saved, ...added]
        .sort((a, b) => b.savedAt - a.savedAt)
        .slice(0, MAX_SAVED),
    };
  });
}
