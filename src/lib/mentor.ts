import * as v from 'valibot';
import { browser } from 'wxt/browser';
import { API_URL } from './config';
import { LensError, type LensErrorData } from './errors';
import type { GitHubAccess } from './github/client';
import type { Source } from './github/plan';

const Lines = v.pipe(v.number(), v.integer(), v.minValue(1));
const Citations = v.array(
  v.object({ source: Lines, first: Lines, last: Lines }),
);
const Statements = v.array(
  v.object({ text: v.string(), citations: Citations }),
);
/** Which parts there are depends on what the answer is about. */
const Answer = v.object({
  explanation: Statements,
  concerns: v.optional(Statements, []),
  bullets: v.optional(Statements, []),
  prerequisites: v.optional(Statements, []),
  requirements: v.optional(Statements, []),
  steps: v.optional(Statements, []),
  files: v.optional(
    v.array(
      v.object({ path: v.string(), reason: v.string(), citations: Citations }),
    ),
    [],
  ),
  commands: v.optional(
    v.array(
      v.object({
        command: v.string(),
        purpose: v.string(),
        citations: Citations,
      }),
    ),
    [],
  ),
  tests: v.optional(Statements, []),
  questions: Statements,
  plan: v.string(),
});
export const MentorReplySchema = v.object({
  answer: Answer,
  /** Parts that the service removed because no source supports them. */
  removed: v.number(),
  provider: v.string(),
  model: v.string(),
  input_tokens: v.number(),
  output_tokens: v.number(),
});
export type MentorReply = v.InferOutput<typeof MentorReplySchema>;
export type Citation = v.InferOutput<typeof Citations>[number];

const StatusSchema = v.variant('available', [
  v.object({ available: v.literal(false) }),
  v.object({
    available: v.literal(true),
    provider: v.string(),
    model: v.string(),
    left: v.number(),
    limit: v.number(),
  }),
]);
export type MentorStatus =
  | v.InferOutput<typeof StatusSchema>
  /** AI needs an account, because the service limits how much each may ask. */
  | { available: 'guest' };

const CODES: Record<string, LensErrorData['code']> = {
  ai_off: 'ai_off',
  ai_limited: 'ai_limited',
  ai_busy: 'ai_busy',
  ai_refused: 'ai_refused',
  ai_timeout: 'ai_timeout',
  session_expired: 'session_expired',
};
const Failure = v.object({ error: v.object({ code: v.string() }) });

function failure(body: unknown, retryAfter: string | null = null): LensError {
  const parsed = v.safeParse(Failure, body);
  const code = parsed.success ? CODES[parsed.output.error.code] : undefined;
  return new LensError(
    code ?? 'ai_failed',
    retryAfter ? Date.now() + Number(retryAfter) * 1000 : undefined,
  );
}

async function call(
  access: GitHubAccess,
  path: string,
  init: RequestInit,
  signal: AbortSignal,
  timeoutMs: number,
): Promise<unknown> {
  const timeout = AbortSignal.timeout(timeoutMs);
  try {
    const response = await fetch(`${API_URL}${path}`, {
      ...init,
      headers: { ...access.headers, 'Content-Type': 'application/json' },
      cache: 'no-store',
      credentials: 'omit',
      signal: AbortSignal.any([signal, timeout]),
    });
    const body: unknown = await response.json().catch((error: unknown) => {
      if (signal.aborted || timeout.aborted) throw error;
      return null;
    });
    if (!response.ok) throw failure(body, response.headers.get('retry-after'));
    return body;
  } catch (error) {
    if (error instanceof LensError) throw error;
    if (signal.aborted) throw new LensError('cancelled');
    if (timeout.aborted) throw new LensError('ai_timeout');
    throw new LensError(navigator.onLine ? 'ai_failed' : 'offline');
  }
}

export async function mentorStatus(
  access: GitHubAccess,
  signal: AbortSignal,
): Promise<MentorStatus> {
  if (access.account === 'guest') return { available: 'guest' };
  const body = await call(access, '/mentor', {}, signal, 10_000);
  const status = v.safeParse(StatusSchema, body);
  if (!status.success) throw new LensError('ai_failed');
  return status.output;
}

/** Longer than the service's own limit, so that the service can say what went wrong. */
const ASK_TIMEOUT_MS = 150_000;

export async function askMentor(
  access: GitHubAccess,
  about: 'issue' | 'pull' | 'portfolio',
  subject: string,
  sources: Source[],
  signal: AbortSignal,
): Promise<MentorReply> {
  // The browser stops a worker that calls no extension API for 30 seconds, even while it waits.
  const awake = setInterval(() => {
    void browser.runtime.getPlatformInfo();
  }, 20_000);
  try {
    const body = await call(
      access,
      `/mentor/${about}`,
      {
        method: 'POST',
        body: JSON.stringify({
          subject,
          sources: sources.map(({ title, url, start, text }) => ({
            title: title.slice(0, 300),
            url,
            start,
            text,
          })),
        }),
      },
      signal,
      ASK_TIMEOUT_MS,
    );
    const reply = v.safeParse(MentorReplySchema, body);
    if (!reply.success) throw failure(body);
    return reply.output;
  } finally {
    clearInterval(awake);
  }
}

/** Answers that someone chose to keep, on this device and for one account only. */
export const KEPT_DAYS = 30;
const MAX_KEPT = 10;
const KEPT_KEY = 'mentor:v1:';
const SourceSchema = v.object({
  title: v.string(),
  url: v.pipe(v.string(), v.startsWith('https://github.com/')),
  lines: v.boolean(),
  start: Lines,
  text: v.string(),
});
const KeptSchema = v.object({
  subject: v.string(),
  keptAt: v.number(),
  reply: MentorReplySchema,
  sources: v.array(SourceSchema),
});
export type KeptAnswer = v.InferOutput<typeof KeptSchema>;

export async function readKept(account: string): Promise<KeptAnswer[]> {
  const key = KEPT_KEY + account;
  const stored = (await browser.storage.local.get(key))[key];
  const all = Array.isArray(stored) ? (stored as unknown[]) : [];
  const oldest = Date.now() - KEPT_DAYS * 86_400_000;
  const kept = all.flatMap((item) => {
    const parsed = v.safeParse(KeptSchema, item);
    return parsed.success && parsed.output.keptAt > oldest
      ? [parsed.output]
      : [];
  });
  if (kept.length !== all.length) await writeKept(account, kept);
  return kept;
}

async function writeKept(account: string, kept: KeptAnswer[]) {
  const key = KEPT_KEY + account;
  if (kept.length === 0) await browser.storage.local.remove(key);
  else await browser.storage.local.set({ [key]: kept });
}

export async function keepAnswer(
  account: string,
  answer: Omit<KeptAnswer, 'keptAt'>,
) {
  const others = (await readKept(account)).filter(
    (k) => k.subject !== answer.subject,
  );
  await writeKept(
    account,
    [{ ...answer, keptAt: Date.now() }, ...others].slice(0, MAX_KEPT),
  );
}

/** Deletes the answer about one subject, or all of them. */
export async function forgetAnswers(account: string, subject: string | null) {
  const kept = subject
    ? (await readKept(account)).filter((k) => k.subject !== subject)
    : [];
  await writeKept(account, kept);
}
