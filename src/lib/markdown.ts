/**
 * Reads a repository's documents as plain text. Nothing here produces HTML: the interface shows
 * only the text of each block, and links to the line it came from.
 */
export interface Block {
  kind: 'heading' | 'text' | 'code';
  /** 1 to 6 for headings, 0 for the rest. */
  level: number;
  text: string;
  /** The first line of the block in the source file, counted from 1. */
  line: number;
}

/** Longer files are read only up to here. */
export const MAX_DOCUMENT_CHARS = 100_000;
/** Patterns can take far longer on long text, so a hostile file could otherwise stall the worker. */
const MAX_TEXT_CHARS = 1000;
const MAX_SENTENCE_CHARS = 300;

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  mdash: '—',
  ndash: '–',
  hellip: '…',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  copy: '©',
  trade: '™',
  reg: '®',
  bull: '•',
  middot: '·',
  rarr: '→',
};

const decode = (whole: string, name: string) => {
  const code = Number(name.replace(/^#x/i, '0x').replace('#', ''));
  return name.startsWith('#')
    ? code > 31 && code < 0x10ffff
      ? String.fromCodePoint(code)
      : ''
    : (ENTITIES[name] ?? whole);
};

/** Removes the markup of one line or paragraph. */
export const plainText = (source: string): string =>
  source
    .slice(0, MAX_TEXT_CHARS)
    // What stands in backticks is shown as written, even when it looks like markup.
    .split(/(`+[^`]+`+)/)
    .map((piece, index) =>
      index % 2 ? piece.replace(/^`+|`+$/g, '') : withoutMarkup(piece),
    )
    .join('')
    .replace(/\s+/g, ' ')
    .trim();

function withoutMarkup(source: string): string {
  return (
    source
      // Images say nothing as text, and badges are images inside links.
      .replace(/!\[[^\]]*\](?:\([^)]*\)|\[[^\]]*\])/g, '')
      .replace(/\[([^\]]*)\](?:\([^)]*\)|\[[^\]]*\])/g, '$1')
      .replace(/<(https?:\/\/[^>\s]+)>/g, '$1')
      .replace(/<[^>]*>/g, '')
      .replace(/(\*\*|__|~~)(.+?)\1/g, '$2')
      .replace(/(^|[\s(])[*_](\S(?:.*?\S)?)[*_](?=$|[\s).,;:!?])/g, '$1$2')
      .replace(/&(#\d{1,7}|#x[\da-f]{1,6}|[a-z]{2,8});/gi, decode)
  );
}

/** Blanks out what must not be read, keeping line breaks so that line numbers stay right. */
const blank = (text: string) => text.replace(/[^\n]/g, '');

export function readMarkdown(source: string): Block[] {
  const lines = source
    .slice(0, MAX_DOCUMENT_CHARS)
    .replace(/\r\n?/g, '\n')
    .replace(/^---\n[\s\S]*?\n---(?=\n|$)/, blank)
    .replace(/<!--[\s\S]*?(?:-->|$)/g, blank)
    .split('\n');
  const blocks: Block[] = [];
  let open: { line: number; parts: string[] } | null = null;
  const flush = () => {
    const text = open && plainText(open.parts.join(' '));
    if (open && text) {
      blocks.push({ kind: 'text', level: 0, text, line: open.line });
    }
    open = null;
  };

  for (let index = 0; index < lines.length; index++) {
    const raw = (lines[index] ?? '').slice(0, MAX_TEXT_CHARS);
    const line = index + 1;
    const fence = /^\s*(`{3,}|~{3,})/.exec(raw)?.[1];
    if (fence) {
      flush();
      const code: string[] = [];
      while (++index < lines.length) {
        const next = lines[index] ?? '';
        if (next.trim().startsWith(fence)) break;
        code.push(next);
      }
      const text = code.join('\n').trim();
      if (text) blocks.push({ kind: 'code', level: 0, text, line: line + 1 });
      continue;
    }
    const heading =
      /^ {0,3}(#{1,6})\s+(.*?)\s*#*\s*$/.exec(raw) ??
      /^\s*<h([1-6])[^>]*>(.*?)<\/h\1>\s*$/i.exec(raw);
    const underline = /^(=+|-{2,})\s*$/.exec(lines[index + 1] ?? '');
    if (heading) {
      flush();
      const [, mark = '', title = ''] = heading;
      const text = plainText(title);
      const level = /^\d$/.test(mark) ? Number(mark) : mark.length;
      if (text) blocks.push({ kind: 'heading', level, text, line });
    } else if (underline && raw.trim() && !open) {
      const text = plainText(raw);
      const level = underline[1]?.startsWith('=') ? 1 : 2;
      if (text) blocks.push({ kind: 'heading', level, text, line });
      index++;
    } else if (!raw.trim() || /^\s*(\||\.\. |\[[^\]]+\]:)/.test(raw)) {
      // Blank lines, tables, link definitions and reStructuredText directives end a paragraph.
      flush();
    } else {
      // Every list item stands on its own, so that a quotation is never a whole list.
      const item = /^\s*(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?(.*)$/.exec(raw);
      if (item) flush();
      open ??= { line, parts: [] };
      open.parts.push((item?.[1] ?? raw).replace(/^\s*>+\s?/, ''));
    }
  }
  flush();
  return blocks;
}

export interface Quote {
  text: string;
  line: number;
}

const shorten = (text: string, max: number) =>
  text.length <= max ? text : `${text.slice(0, max).replace(/\s+\S*$/, '')} …`;

/** The first paragraphs that read as sentences, which is where projects say what they are. */
export function introduction(blocks: Block[]): Quote[] {
  const quotes: Quote[] = [];
  let length = 0;
  for (const { kind, text, line } of blocks) {
    // A line that ends in a colon only introduces what follows it.
    if (kind !== 'text' || text.split(' ').length < 6 || text.endsWith(':')) {
      continue;
    }
    quotes.push({ text: shorten(text, 420), line });
    length += text.length;
    if (quotes.length === 3 || length > 350) break;
  }
  return quotes;
}

export const outline = (blocks: Block[]) =>
  blocks
    .filter(({ kind, level }) => kind === 'heading' && level <= 2)
    .slice(1, 13)
    .map(({ text, line }) => ({ text: shorten(text, 60), line }));

/** What contributing guides commonly ask for. A match quotes the guide, so the reader can judge. */
const TOPICS = {
  discuss: {
    name: 'Talking to maintainers first',
    pattern:
      /\b(open|create|file|discuss|comment)\b[^.]*\b(issue|discussion)s?\b[^.]*\b(before|first|prior)\b|\b(before|prior to)\b[^.]*\b(open|create|start|submit)\w*\b[^.]*\b(issue|discuss)/i,
  },
  tests: {
    name: 'Tests',
    pattern:
      /\b(add|write|includ|run|updat|pass|need|requir)\w*\b[^.]*\btests?\b|\btests?\b[^.]*\b(pass|required|must)\b/i,
  },
  style: {
    name: 'Code style',
    pattern:
      /\b(lint(er|ing)?|code style|coding style|style guide|prettier|eslint|clippy|rustfmt|gofmt)\b|\b(use|using|with)\s+(ruff|black)\b/i,
  },
  commits: {
    name: 'Commit or title format',
    pattern: /\bconventional commits?\b|\bcommit messages?\b|\bPR titles?\b/i,
  },
  changelog: {
    name: 'A changelog entry',
    pattern: /\bchangesets?\b|\bchange ?log\b|\brelease notes?\b/i,
  },
  agreement: {
    name: 'A signed agreement',
    pattern:
      /\bcontributor licen[sc]e agreement\b|\bCLA\b|\bsign(ed)?-off\b|\bdeveloper certificate of origin\b|\bDCO\b/i,
  },
  ai: {
    name: 'Rules about AI tools',
    pattern:
      /\b(AI|LLM|agent)[- ](generated|assisted|written|tools?|slop)\b|\bgenerative AI\b|\b(AI|LLMs?|Copilot|ChatGPT)\b[^.]*\b(disclos|policy|allowed|accept|not)\w*/i,
  },
} as const;

export interface Requirement extends Quote {
  id: keyof typeof TOPICS;
  name: string;
}

export function requirements(blocks: Block[]): Requirement[] {
  const sentences = (kind: Block['kind']) =>
    blocks
      .filter((block) => block.kind === kind)
      .flatMap(({ text, line }) =>
        text
          .split(/(?<=[.!?])\s+(?=[A-Z])/)
          .map((part) => ({ text: part.slice(0, MAX_SENTENCE_CHARS), line })),
      );
  // Sentences are preferred to headings, which only name a subject.
  const candidates = [...sentences('text'), ...sentences('heading')];
  return (Object.keys(TOPICS) as (keyof typeof TOPICS)[]).flatMap((id) => {
    const { name, pattern } = TOPICS[id];
    const found = candidates.find(({ text }) => pattern.test(text));
    return found
      ? [{ id, name, text: shorten(found.text, 220), line: found.line }]
      : [];
  });
}
