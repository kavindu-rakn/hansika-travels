import { describe, expect, it } from 'vitest';
import { EnvError, parseEnquiryConfig, parseEnv } from '../../../src/server/env';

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

describe('parseEnquiryConfig', () => {
  const secrets = {
    TURNSTILE_SECRET_KEY: '1x0000000000000000000000000000000AA',
    IP_HASH_SECRET: 'f'.repeat(64),
  };

  it('fills in safe defaults around the two secrets', () => {
    expect(parseEnquiryConfig(secrets)).toEqual({
      ok: true,
      value: {
        enabled: true,
        dailyLimit: 200,
        turnstileHostnames: [],
        turnstileSecret: secrets.TURNSTILE_SECRET_KEY,
        ipHashSecret: secrets.IP_HASH_SECRET,
      },
    });
  });

  it('reads the kill switch, the quota and a tidy hostname list', () => {
    const result = parseEnquiryConfig({
      ...secrets,
      ENQUIRIES_ENABLED: 'false',
      ENQUIRY_DAILY_LIMIT: '25',
      TURNSTILE_HOSTNAMES: ' hansika.example , www.hansika.example,, ',
    });
    expect(result.ok && result.value).toMatchObject({
      enabled: false,
      dailyLimit: 25,
      turnstileHostnames: ['hansika.example', 'www.hansika.example'],
    });
  });

  it.each<[string, Record<string, unknown>, string]>([
    ['a missing bot-check secret', { IP_HASH_SECRET: 'f'.repeat(64) }, 'TURNSTILE_SECRET_KEY'],
    ['a short hashing secret', { ...secrets, IP_HASH_SECRET: 'short' }, 'IP_HASH_SECRET'],
    ['a zero quota', { ...secrets, ENQUIRY_DAILY_LIMIT: '0' }, 'ENQUIRY_DAILY_LIMIT'],
    [
      'a quota that is not a number',
      { ...secrets, ENQUIRY_DAILY_LIMIT: 'lots' },
      'ENQUIRY_DAILY_LIMIT',
    ],
    [
      'a kill switch that is not true or false',
      { ...secrets, ENQUIRIES_ENABLED: 'yes' },
      'ENQUIRIES_ENABLED',
    ],
  ])('refuses %s, naming the key', (_label, raw, key) => {
    const result = parseEnquiryConfig(raw);
    expect(!result.ok && result.error.invalidKeys).toContain(key);
  });

  it('never echoes a secret into the error', () => {
    const result = parseEnquiryConfig({
      TURNSTILE_SECRET_KEY: '',
      IP_HASH_SECRET: 'sk_live_do-not-print',
    });
    expect(!result.ok && result.error.message).not.toContain('sk_live_do-not-print');
  });
});
