import { env } from 'cloudflare:workers';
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
