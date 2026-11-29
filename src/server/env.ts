import * as z from 'zod';
import { LOG_LEVELS, type LogLevel } from '../application/ports/logger';
import { err, ok, type Result } from '../domain/shared/result';

/**
 * Typed, validated configuration (AGENTS.md §11.8). The Worker reads its bindings and variables
 * here and nowhere else. Invalid configuration fails fast with the names of the bad keys, never
 * their values, so a secret can't end up in an error message.
 *
 * Site-wide settings are parsed for every request. Each feature's settings are parsed only when
 * that feature runs, so a missing enquiry secret turns enquiries off instead of breaking the site.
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

function invalidKeys(error: z.ZodError): string[] {
  return [...new Set(error.issues.map((issue) => issue.path.join('.') || '(root)'))];
}

export function parseEnv(raw: unknown): AppEnv {
  const parsed = envSchema.safeParse(raw);
  if (!parsed.success) throw new EnvError(invalidKeys(parsed.error));
  return {
    demoMode: parsed.data.DEMO_MODE === 'true',
    logLevel: parsed.data.LOG_LEVEL,
  };
}

const enquirySchema = z.object({
  ENQUIRIES_ENABLED: z.enum(['true', 'false']).default('true'),
  ENQUIRY_DAILY_LIMIT: z.coerce.number().int().min(1).max(10_000).default(200),
  TURNSTILE_HOSTNAMES: z.string().max(500).default(''),
  TURNSTILE_SECRET_KEY: z.string().min(1).max(200),
  IP_HASH_SECRET: z.string().min(32).max(200),
});

export interface EnquiryConfig {
  readonly enabled: boolean;
  readonly dailyLimit: number;
  readonly turnstileHostnames: readonly string[];
  readonly turnstileSecret: string;
  readonly ipHashSecret: string;
}

/** Settings for the public enquiry form. On failure, lists the bad keys (never their values). */
export function parseEnquiryConfig(raw: unknown): Result<EnquiryConfig, EnvError> {
  const parsed = enquirySchema.safeParse(raw);
  if (!parsed.success) return err(new EnvError(invalidKeys(parsed.error)));
  const data = parsed.data;
  return ok({
    enabled: data.ENQUIRIES_ENABLED === 'true',
    dailyLimit: data.ENQUIRY_DAILY_LIMIT,
    turnstileHostnames: data.TURNSTILE_HOSTNAMES.split(',')
      .map((hostname) => hostname.trim())
      .filter((hostname) => hostname !== ''),
    turnstileSecret: data.TURNSTILE_SECRET_KEY,
    ipHashSecret: data.IP_HASH_SECRET,
  });
}
