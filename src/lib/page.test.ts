import { describe, expect, it } from 'vitest';
import { parseGitHubUrl } from './page';

const repository = { kind: 'repository', owner: 'facebook', repo: 'react' };

describe('parseGitHubUrl', () => {
  it.each([
    ['https://github.com/facebook/react', repository],
    ['https://github.com/facebook/react/', repository],
    [
      'https://github.com/facebook/react/tree/main/packages?x=1#readme',
      repository,
    ],
    ['https://github.com/facebook/react/issues', repository],
    ['https://github.com/facebook/react/issues/new', repository],
    [
      'https://github.com/facebook/react/issues/12',
      { kind: 'issue', owner: 'facebook', repo: 'react', number: 12 },
    ],
    [
      'https://github.com/facebook/react/pull/34/files',
      { kind: 'pull', owner: 'facebook', repo: 'react', number: 34 },
    ],
    [
      'https://github.com/YushBytes?tab=repositories',
      { kind: 'profile', login: 'YushBytes' },
    ],
    [
      'https://github.com/orgs/facebook',
      { kind: 'profile', login: 'facebook' },
    ],
    [
      'https://github.com/YushBytes/.github',
      { kind: 'repository', owner: 'YushBytes', repo: '.github' },
    ],
  ])('recognizes %s', (url, expected) => {
    expect(parseGitHubUrl(url)).toEqual(expected);
  });

  it.each([
    'https://github.com/',
    'https://github.com/settings/profile',
    'https://github.com/Notifications',
    'https://github.com/orgs/facebook/repositories',
    'https://github.com/a%2Fb/c',
    'https://github.com/facebook/react/issues/0',
  ])('has nothing to describe on %s', (url) => {
    expect(parseGitHubUrl(url)).toBe('unsupported');
  });

  it.each([
    undefined,
    '',
    'not a url',
    'http://github.com/facebook/react',
    'https://github.com.evil.example/facebook/react',
    'https://gist.github.com/a/b',
    'https://example.com/?u=https://github.com/facebook/react',
  ])('ignores %s', (url) => {
    expect(parseGitHubUrl(url)).toBeNull();
  });
});
