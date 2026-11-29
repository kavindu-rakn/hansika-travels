import * as z from 'zod';
import { LOG_LEVELS, type LogLevel } from '../application/ports/logger';

/**
 * Typed, validated configuration (AGENTS.md §11.8). The Worker reads its bindings and variables
 * here and nowhere else. Invalid configuration fails fast with the names of the bad keys, never
 * their values, so a secret can't end up in an error message.
 *
 * Bindings (D1, R2) and secrets (Turnstile, auth) are added as each phase needs them.
 */
const envSchema = z.object({
  DEMO_MODE: z.enum(['true', 'false']),
  LOG_LEVEL: z.enum(LOG_LEVELS).default('info'),
});

export interface AppEnv {
  /** Shows the "Demo content" notice and replaces unset contact details with explanations. */
  readonly demoMode: boolean;
  readonly logLevel: LogLevel;
}

export class EnvError extends Error {
  override readonly name = 'EnvError';

  constructor(readonly invalidKeys: readonly string[]) {
    super(
      `Invalid or missing configuration: ${invalidKeys.join(', ')}. Check wrangler.jsonc vars and secrets.`,
    );
  }
}

export function parseEnv(raw: unknown): AppEnv {
  const parsed = envSchema.safeParse(raw);
  if (!parsed.success) {
    const keys = [...new Set(parsed.error.issues.map((issue) => issue.path.join('.') || '(root)'))];
    throw new EnvError(keys);
  }
  return {
    demoMode: parsed.data.DEMO_MODE === 'true',
    logLevel: parsed.data.LOG_LEVEL,
  };
}
