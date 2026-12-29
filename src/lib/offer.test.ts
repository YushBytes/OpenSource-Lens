import { expect, it } from 'vitest';
import { findOffer } from './offer';

it('finds the offer of the first trial, and shows the sentence that makes it', () => {
  // fsdatalab/quail, issue 299, as written on 2026-11-18.
  expect(
    findOffer(
      "I'll trace the extraction path and find where it short-circuits after the first match. The fix should return all matching positions. Can I grab this?",
    ),
  ).toBe('Can I grab this?');
  // Balu90007/grain-size-stats, issue 2: a typographic apostrophe.
  expect(
    findOffer('Hi! I’d like to work on this. Should the curve connect them?'),
  ).toBe('I’d like to work on this.');
});

it.each([
  // From sgl-project/sglang, issues 18427 and 19612.
  "Hi, I'm willing to take this task.",
  '@someone can I take it?',
  'I was wondering if this item needs any more work. I am willing to contribute to this.',
  'Is there remaining work? I can help finish redirects.',
  "I'd like to take this one. Both earlier attempts were closed.",
  'Hi all — claiming this issue. Starting the audit now.',
  'Hi, I would like to pick up the remaining work from #39359 (which was closed as stale).',
  '@someone Hey, can I work on this?',
  "PR #19629 appears abandoned since March — happy to rebase and complete it if @x isn't continuing.",
  // Common variants.
  'Can I please work on this issue?',
  'May I take this one?',
  'could i pick this up',
  'Can I have this one?',
  'Can I give it a try?',
  'I want to work on this.',
  'I would love to tackle this!',
  "I'd be happy to work on this",
  "I'm interested in working on this issue.",
  'I will take this one',
  "I'll look into this.",
  "I'll open a PR for that tomorrow",
  "I'm working on it",
  "I'm currently working on this",
  "I've started working on this",
  'Let me fix this.',
  "I'm on it",
  'Working on this now.',
  'Please assign this to me',
  'Please assign me',
  'assign me this issue please',
  'If nobody is on it, can I handle this?',
  'Should I open a PR?',
])('reads as an offer: %s', (text) => {
  expect(findOffer(text)).not.toBeNull();
});

it.each([
  // Reproducing it, or asking for help.
  'Can I reproduce this on Linux?',
  "I'll try to reproduce this tomorrow.",
  'I can reproduce this with version 2.',
  'How can I fix this?',
  'Can I fix this by updating?',
  'How do I work around this?',
  'Can I work around this?',
  'Can I have more details?',
  'Can I try this on Windows?',
  'I am working with version 2 and see the same.',
  "I'm working on a project that needs this.",
  "I'm working on this project for school.",
  'Does this work on Linux?',
  'I would like to see this.',
  "I'll take that as a no.",
  // Who else might do it.
  'Maybe someone could take this?',
  'I think Bob will take this.',
  'I guess @ann is going to work on this.',
  'Is anyone working on this?',
  'Can someone work on this?',
  'You could work on this if you like.',
  // Not wanting to, or not any more.
  "I can't work on this.",
  "I'm not working on this.",
  "I'm no longer working on this.",
  "I won't be able to take this.",
  // What somebody else said.
  '> Can I work on this?\n\njust do it.',
  'She wrote “I will take this” last week.',
  'He said "can I grab this?" and left.',
  '```\nCan I work on this?\n```\nThat is the text of the form.',
  '<!-- Can I work on this? -->',
  '',
])('does not read as an offer: %s', (text) => {
  expect(findOffer(text)).toBeNull();
});

it('shows the offer in a long sentence, and stays fast on hostile text', () => {
  const excerpt = findOffer(`${'very '.repeat(60)}good, so can I grab this?`);
  expect(excerpt).toMatch(/^… .*can I grab this\?$/);
  expect(excerpt?.length).toBeLessThan(210);
  const start = performance.now();
  for (const text of ['i ', "i'm ", 'the a ', '"', '`', '> ', 'a.', '- '])
    findOffer(text.repeat(5000));
  expect(performance.now() - start).toBeLessThan(500);
});
