import * as v from 'valibot';

/** GitHub serves only the first 1,000 matches of any search. */
export const PAGE_SIZE = 20;
export const MAX_PAGE = 1000 / PAGE_SIZE;
const MAX_QUERY = 256;

export const Language = v.pipe(
  v.string(),
  v.trim(),
  v.regex(/^[\w#+.'*\- ]{1,40}$/),
);
/** GitHub's own rule for topic names. */
export const Topic = v.pipe(
  v.string(),
  v.trim(),
  v.toLowerCase(),
  v.transform((topic) => topic.replace(/\s+/g, '-')),
  v.regex(/^[a-z0-9][a-z0-9-]{0,49}$/),
);

export const LICENSES = {
  mit: 'MIT',
  'apache-2.0': 'Apache 2.0',
  'gpl-3.0': 'GPL 3.0',
  'agpl-3.0': 'AGPL 3.0',
  'lgpl-3.0': 'LGPL 3.0',
  'mpl-2.0': 'MPL 2.0',
  'bsd-2-clause': 'BSD 2-Clause',
  'bsd-3-clause': 'BSD 3-Clause',
  unlicense: 'Unlicense',
} as const;
export type License = keyof typeof LICENSES;

export const ACTIVITY = {
  week: { name: 'Past week', days: 7 },
  month: { name: 'Past month', days: 30 },
  year: { name: 'Past year', days: 365 },
} as const;
export type ActivityWindow = keyof typeof ACTIVITY;

export const SORTS = {
  best: { name: 'Best match', param: null },
  updated: { name: 'Recently updated', param: 'updated' },
  stars: { name: 'Most stars', param: 'stars' },
  forks: { name: 'Most forks', param: 'forks' },
  help: { name: 'Most help wanted issues', param: 'help-wanted-issues' },
} as const;
export type Sort = keyof typeof SORTS;

const keys = <T extends object>(object: T) =>
  Object.keys(object) as [keyof T & string, ...(keyof T & string)[]];
const Stars = v.nullable(v.pipe(v.number(), v.integer(), v.minValue(0)));

export const FiltersSchema = v.object({
  text: v.pipe(v.string(), v.maxLength(150)),
  languages: v.pipe(v.array(Language), v.maxLength(5)),
  topics: v.pipe(v.array(Topic), v.maxLength(5)),
  licenses: v.pipe(v.array(v.picklist(keys(LICENSES))), v.maxLength(9)),
  minStars: Stars,
  maxStars: Stars,
  activity: v.nullable(v.picklist(keys(ACTIVITY))),
  goodFirstIssues: v.boolean(),
  helpWanted: v.boolean(),
  sort: v.picklist(keys(SORTS)),
  page: v.pipe(v.number(), v.integer(), v.minValue(1), v.maxValue(MAX_PAGE)),
});
export type Filters = v.InferOutput<typeof FiltersSchema>;

export const NO_FILTERS: Filters = {
  text: '',
  languages: [],
  topics: [],
  licenses: [],
  minStars: null,
  maxStars: null,
  activity: null,
  goodFirstIssues: false,
  helpWanted: false,
  sort: 'best',
  page: 1,
};

/** GitHub refuses an empty search, so nothing is sent until there is something to look for. */
export const isEmpty = (filters: Filters) =>
  JSON.stringify({ ...filters, sort: 'best', page: 1 }) ===
  JSON.stringify(NO_FILTERS);

/** A calendar day, so the same search keeps the same address, and cache entry, all day. */
export const daysAgo = (days: number, now: number) =>
  new Date(now - days * 86_400_000).toISOString().slice(0, 10);

const quote = (value: string) => (value.includes(' ') ? `"${value}"` : value);

/**
 * GitHub matches any of several languages or licenses, but requires every topic. Private
 * repositories are always excluded, so they cannot appear whatever a token allows.
 */
export function buildQuery(filters: Filters, now: number): string | null {
  const { minStars, maxStars, activity } = filters;
  const stars =
    minStars !== null && maxStars !== null
      ? `stars:${String(minStars)}..${String(maxStars)}`
      : minStars !== null
        ? `stars:>=${String(minStars)}`
        : maxStars !== null
          ? `stars:<=${String(maxStars)}`
          : null;
  const query = [
    filters.text.trim().replace(/\s+/g, ' '),
    ...filters.languages.map((name) => `language:${quote(name)}`),
    ...filters.topics.map((name) => `topic:${name}`),
    ...filters.licenses.map((name) => `license:${name}`),
    stars,
    activity && `pushed:>=${daysAgo(ACTIVITY[activity].days, now)}`,
    filters.goodFirstIssues && 'good-first-issues:>=1',
    filters.helpWanted && 'help-wanted-issues:>=1',
    'is:public archived:false',
  ]
    .filter(Boolean)
    .join(' ');
  return query.length <= MAX_QUERY ? query : null;
}

export function searchPath(
  query: string,
  {
    sort = 'best',
    page = 1,
    perPage = PAGE_SIZE,
  }: { sort?: Sort; page?: number; perPage?: number },
) {
  const params = new URLSearchParams({ q: query });
  const by = SORTS[sort].param;
  if (by) params.set('sort', by);
  params.set('per_page', String(perPage));
  params.set('page', String(page));
  return `search/repositories?${params.toString()}`;
}

/** Filters live in the page address, so Back, Reload and links from the popup all work. */
export function toParams(filters: Filters): URLSearchParams {
  const params = new URLSearchParams();
  const set = (name: string, value: string | number | null | false) => {
    if (value !== null && value !== false && value !== '')
      params.set(name, String(value));
  };
  set('q', filters.text);
  for (const name of filters.languages) params.append('language', name);
  for (const name of filters.topics) params.append('topic', name);
  for (const name of filters.licenses) params.append('license', name);
  set('min', filters.minStars);
  set('max', filters.maxStars);
  set('activity', filters.activity);
  set('first', filters.goodFirstIssues && 1);
  set('help', filters.helpWanted && 1);
  set('sort', filters.sort !== 'best' && filters.sort);
  set('page', filters.page > 1 && filters.page);
  return params;
}

/** Anything in the address that is not a valid filter is ignored. */
export function fromParams(params: URLSearchParams): Filters {
  const number = (name: string) =>
    params.has(name) ? Number(params.get(name)) : null;
  const candidate: Record<string, unknown> = {
    text: params.get('q') ?? '',
    languages: params.getAll('language'),
    topics: params.getAll('topic'),
    licenses: params.getAll('license'),
    minStars: number('min'),
    maxStars: number('max'),
    activity: params.get('activity'),
    goodFirstIssues: params.has('first'),
    helpWanted: params.has('help'),
    sort: params.get('sort') ?? 'best',
    page: number('page') ?? 1,
  };
  const filters = { ...NO_FILTERS };
  for (const [name, schema] of Object.entries(FiltersSchema.entries)) {
    const parsed = v.safeParse(schema, candidate[name]);
    if (parsed.success) Object.assign(filters, { [name]: parsed.output });
  }
  return filters;
}
