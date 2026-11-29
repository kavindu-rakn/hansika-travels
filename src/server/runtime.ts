import { env } from 'cloudflare:workers';
import type { PlatformBindings } from './container';
import { parseEnv, type AppEnv } from './env';

/**
 * Reads the Worker environment through the validated schema. This is the only module that imports
 * `cloudflare:workers`, which keeps every other module runnable under plain Node in tests.
 *
 * It works at request time and during prerendering (the adapter prerenders inside workerd).
 */
export function loadAppEnv(): AppEnv {
  return parseEnv(env);
}

/** Bindings and raw variables, for features that parse their own settings when they run. */
export function loadPlatform(): PlatformBindings {
  return { db: env.DB, raw: env };
}
