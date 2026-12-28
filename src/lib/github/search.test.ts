import { describe, expect, it } from 'vitest';
import {
  buildQuery,
  fromParams,
  isEmpty,
  NO_FILTERS,
  searchPath,
  toParams,
  type Filters,
} from './search';

const now = Date.parse('2026-12-28T15:00:00Z');
const all: Filters = {
  text: 'code editor',
  languages: ['Rust', 'Jupyter Notebook'],
  topics: ['cli'],
  licenses: ['mit', 'apache-2.0'],
  minStars: 100,
  maxStars: 5000,
  activity: 'month',
  goodFirstIssues: true,
  helpWanted: true,
  sort: 'help',
  page: 3,
};

describe('buildQuery', () => {
  it('turns every filter into a GitHub qualifier', () => {
    expect(buildQuery(all, now)).toBe(
      'code editor language:Rust language:"Jupyter Notebook" topic:cli license:mit license:apache-2.0 stars:100..5000 pushed:>=2026-11-28 good-first-issues:>=1 help-wanted-issues:>=1 is:public archived:false',
    );
  });

  it('supports a star range that is open on either side', () => {
    const minimum = { ...NO_FILTERS, minStars: 0 };
    const maximum = { ...NO_FILTERS, maxStars: 50 };
    expect(buildQuery(minimum, now)).toContain('stars:>=0');
    expect(buildQuery(maximum, now)).toContain('stars:<=50');
  });

  it('refuses a query longer than GitHub accepts', () => {
    const topics = Array.from({ length: 5 }, (_, i) =>
      `${String(i)}long`.padEnd(50, 'x'),
    );
    expect(buildQuery({ ...NO_FILTERS, topics }, now)).toBeNull();
  });
});

it('asks GitHub to sort only when a sort is chosen', () => {
  expect(searchPath('a b', { sort: 'best' })).toBe(
    'search/repositories?q=a+b&per_page=20&page=1',
  );
  expect(searchPath('a', { sort: 'help', page: 2 })).toContain(
    'sort=help-wanted-issues&per_page=20&page=2',
  );
});

describe('filters in the page address', () => {
  it('survive a round trip', () => {
    expect(fromParams(toParams(all))).toEqual(all);
    expect(toParams(NO_FILTERS).toString()).toBe('');
  });

  it('ignores values that are not valid', () => {
    const params = new URLSearchParams(
      'language=Rust stars:>1&topic=a"b&license=none&min=-1&max=x&activity=ever&sort=bad&page=900',
    );
    expect(fromParams(params)).toEqual(NO_FILTERS);
  });

  it('knows when there is nothing to search for', () => {
    expect(isEmpty({ ...NO_FILTERS, sort: 'stars', page: 4 })).toBe(true);
    expect(isEmpty({ ...NO_FILTERS, minStars: 0 })).toBe(false);
  });
});
