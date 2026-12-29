/**
 * Finds the sentence in which someone offers to do an issue. It reads words, not intentions, so
 * the interface shows the sentence and calls it a possible offer.
 */
const MAX_COMMENT_CHARS = 5000;
const MAX_SENTENCE_CHARS = 500;
const MAX_EXCERPT_CHARS = 200;

/** The work itself: “this”, “it” or “the remaining work”, but not “this project” or “that as a no”. */
const WORK =
  '(?:(?:this|that|it|these|those)(?! (?:as|opportunity|chance|time|project|machine|computer|laptop|app|version|way|repo|repository|branch)\\b)|(?:the|your|this|that) (?:[\\w-]+ ){0,2}(?:issues?|tasks?|tickets?|bugs?|features?|items?|work|parts?|fix|implementation|changes?|docs?|documentation|tests?|migration|refactor(?:ing)?|cleanup|rest)|one of these)\\b';
const DO =
  '(?:work(?:ing)? on|tak(?:e|ing)(?: on| over| up| care of)?|pick(?:ing)?(?: up)?|grab(?:bing)?|claim(?:ing)?|tackl(?:e|ing)|handl(?:e|ing)|fix(?:ing)?|implement(?:ing)?|solv(?:e|ing)|resolv(?:e|ing)|address(?:ing)?|complet(?:e|ing)|finish(?:ing)?|contribut(?:e|ing) to|help(?:ing)?(?: out)? with|look(?:ing)? into|investigat(?:e|ing)|(?:giv(?:e|ing)|hav(?:e|ing)) (?:a (?:go|try|shot|crack|stab) at)|try(?:ing)?(?: to)? (?:fix|solve|implement|tackle|resolve)(?:ing)?|start(?:ing)?(?: work(?:ing)?)? on|(?:rebase|update|revive) and (?:complete|finish))';
const TASK = `${DO} (?:on )?${WORK}(?! (?:by|without|locally|myself in)\\b)`;
const SOFTLY = '(?:(?:please|also|just|maybe|perhaps|still|then|now) )?';
const PULL =
  '(?:open(?:ing)?|submit(?:ting)?|send(?:ing)?|rais(?:e|ing)|creat(?:e|ing)|mak(?:e|ing)|prepar(?:e|ing)|put(?:ting)? up) (?:a|the|my) (?:[\\w-]+ ){0,2}(?:prs?|pull request|patch)\\b';

const OFFERS = [
  // “Can I grab this?”, but not “How can I fix this?”, which asks for help.
  `(?<!\\b(?:how|where|when|what|why|which \\w+) )\\b(?:can|could|may|might|shall|should) i ${SOFTLY}(?:${TASK}|${PULL}|(?:have|do|try|get) (?:this|it|this (?:one|issue|task))(?= *(?:[?!.,]|$|please\\b))|be assigned\\b|give (?:this|it) an? (?:go|try|shot|crack|stab)\\b)`,
  // “I'd like to work on this”, “I'm willing to take this”, “happy to finish it”.
  `\\bi(?:'d| would)? ${SOFTLY}(?:really )?(?:like|love|want|prefer|wish) to ${SOFTLY}(?:try to |help )?(?:${TASK}|${PULL}|be assigned\\b|contribute(?= *(?:[?!.,]|$|here\\b))|give (?:this|it) an? (?:go|try|shot|crack|stab)\\b)`,
  `(?:\\bi(?:'m| am|'d be| would be) (?:\\w+ )?|(?:^|[^\\w' ] *))(?:happy|glad|willing|interested|keen|ready|available|able|eager|excited) (?:to|in) ${SOFTLY}(?:${TASK}|${PULL}|contribut(?:e|ing) to ${WORK})`,
  // “I'll take this”, “I'm working on it”, “let me fix this”.
  `\\b(?:i(?:'ll| will| can|'m| am)|let me|i(?:'m| am) (?:going to|planning to|currently|already)|i(?:'ve| have) (?:started|begun)) ${SOFTLY}(?:try to )?(?:${TASK}|${PULL}|give (?:this|it) an? (?:go|try|shot|crack|stab)\\b)`,
  `\\bi can help (?:out|with|fix|finish|implement|complete)\\b`,
  `\\bi(?:'m| am) on (?:it|this)\\b`,
  // “Claiming this issue”, “Working on this now”, at the start of what someone says.
  `(?:^|[^\\w' ] *)(?:claiming|taking|grabbing|picking up|working on) ${WORK}`,
  `\\bassign (?:(?:this|it|the issue|this issue|this one)(?: to)? )?me\\b|\\bassign (?:this|it|the issue|this issue|this one) to me\\b`,
].map((pattern) => new RegExp(pattern, 'i'));

/** Blanks out text without moving the rest, so that positions stay right. */
const blank = (text: string) => text.replace(/[^\n]/g, ' ');

/** What this person wrote, sentence by sentence, without code, hidden text and quotations. */
export function* ownSentences(comment: string) {
  const original = comment.slice(0, MAX_COMMENT_CHARS);
  const own = original
    .replace(/[‘’]/g, "'")
    .replace(/^ *(`{3,}|~{3,})[\s\S]*?(?:^ *\1|$(?![\s\S]))/gm, blank)
    .replace(/<!--[\s\S]*?(?:-->|$)/g, blank)
    .replace(/^ {0,3}>.*$/gm, blank)
    .replace(/["“][^"“”\n]{1,300}["”]/g, blank)
    .replace(/`[^`\n]{1,300}`/g, blank);
  for (const { 0: sentence, index } of own.matchAll(
    /[^\n.!?]+(?:[.!?](?!\s)[^\n.!?]*)*[.!?]*/g,
  )) {
    const text = sentence.trim().slice(0, MAX_SENTENCE_CHARS);
    if (!text) continue;
    const start = index + sentence.length - sentence.trimStart().length;
    yield { text, written: original.slice(start, start + text.length) };
  }
}

export function findOffer(comment: string): string | null {
  for (const { text, written } of ownSentences(comment)) {
    const at = OFFERS.map((offer) => offer.exec(text)?.index ?? -1).find(
      (i) => i >= 0,
    );
    if (at === undefined) continue;
    // A long sentence is shown from shortly before the offer.
    const from =
      at + 60 < MAX_EXCERPT_CHARS ? 0 : text.lastIndexOf(' ', at - 20) + 1;
    const shown = written
      .slice(from, from + MAX_EXCERPT_CHARS)
      .replace(/\s+/g, ' ');
    const whole = written.length - from <= MAX_EXCERPT_CHARS;
    return `${from > 0 ? '… ' : ''}${whole ? shown : `${shown.replace(/\s+\S*$/, '')} …`}`;
  }
  return null;
}
