import { describe, expect, it } from 'vitest';
import { EnvError, parseEnv } from '../../../src/server/env';

describe('parseEnv', () => {
  it('parses a valid environment', () => {
    expect(parseEnv({ DEMO_MODE: 'false', LOG_LEVEL: 'warn' })).toEqual({
      demoMode: false,
      logLevel: 'warn',
    });
  });

  it('defaults the log level and ignores bindings it does not know about', () => {
    expect(parseEnv({ DEMO_MODE: 'true', ASSETS: { fetch: () => null } })).toEqual({
      demoMode: true,
      logLevel: 'info',
    });
  });

  it('fails fast, naming the bad keys', () => {
    expect(() => parseEnv({ LOG_LEVEL: 'loud' })).toThrow(EnvError);
    try {
      parseEnv({ LOG_LEVEL: 'loud' });
    } catch (error) {
      expect(error).toBeInstanceOf(EnvError);
      if (error instanceof EnvError)
        expect([...error.invalidKeys].sort()).toEqual(['DEMO_MODE', 'LOG_LEVEL']);
    }
  });

  it('never echoes a value into the error, so secrets cannot leak through it', () => {
    const secretLooking = 'sk_live_do-not-print-me';
    expect(() => parseEnv({ DEMO_MODE: secretLooking })).toThrow(/DEMO_MODE/);
    expect(() => parseEnv({ DEMO_MODE: secretLooking })).not.toThrow(new RegExp(secretLooking));
  });

  it('rejects a missing environment entirely', () => {
    expect(() => parseEnv(undefined)).toThrow(EnvError);
  });
});
