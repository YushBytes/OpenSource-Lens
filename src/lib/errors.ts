import * as v from 'valibot';

export const LensErrorSchema = v.object({
  code: v.picklist([
    'ai_busy',
    'ai_failed',
    'ai_limited',
    'ai_off',
    'ai_refused',
    'ai_timeout',
    'cancelled',
    'forbidden',
    'internal',
    'invalid_response',
    'invalid_search',
    'library_full',
    'network',
    'not_found',
    'offline',
    'rate_limited',
    'search_limited',
    'service_unavailable',
    'session_expired',
    'sign_in_failed',
    'sources_changed',
    'timeout',
  ]),
  /** When a rate limit ends, in epoch milliseconds. */
  retryAt: v.optional(v.number()),
});

export type LensErrorData = v.InferOutput<typeof LensErrorSchema>;

export class LensError extends Error {
  constructor(
    readonly code: LensErrorData['code'],
    readonly retryAt?: number,
  ) {
    super(code);
    this.name = 'LensError';
  }

  static from(error: unknown): LensError {
    return error instanceof LensError ? error : new LensError('internal');
  }

  toJSON(): LensErrorData {
    return {
      code: this.code,
      ...(this.retryAt !== undefined && { retryAt: this.retryAt }),
    };
  }
}
