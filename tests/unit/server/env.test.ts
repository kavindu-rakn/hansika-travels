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
  // Local settings, as in .dev.vars: Cloudflare's test secret, explicitly allowed.
  const secrets = {
    TURNSTILE_SECRET_KEY: '1x0000000000000000000000000000000AA',
    ALLOW_TEST_TURNSTILE: 'true',
    IP_HASH_SECRET: 'f'.repeat(64),
  };
  // Deployed settings: a real-looking secret and the site's hostnames.
  const production = {
    TURNSTILE_SECRET_KEY: '0x4AAAAAAAexampleRealLookingSecret',
    TURNSTILE_HOSTNAMES: 'hansika.example',
    IP_HASH_SECRET: 'f'.repeat(64),
  };

  it('fills in safe defaults around the secrets', () => {
    expect(parseEnquiryConfig(secrets)).toEqual({
      ok: true,
      value: {
        enabled: true,
        dailyLimit: 200,
        turnstileHostnames: [],
        turnstileSecret: secrets.TURNSTILE_SECRET_KEY,
        turnstileTestKeys: true,
        ipHashSecret: secrets.IP_HASH_SECRET,
      },
    });
  });

  it('accepts a real secret with hostnames, and marks it as not a test key', () => {
    const result = parseEnquiryConfig(production);
    expect(result.ok && result.value).toMatchObject({
      turnstileTestKeys: false,
      turnstileHostnames: ['hansika.example'],
    });
  });

  it('refuses the test secret wherever test keys are not explicitly allowed', () => {
    const deployed = {
      TURNSTILE_SECRET_KEY: secrets.TURNSTILE_SECRET_KEY,
      IP_HASH_SECRET: secrets.IP_HASH_SECRET,
    };
    for (const raw of [deployed, { ...secrets, ALLOW_TEST_TURNSTILE: 'false' }]) {
      const result = parseEnquiryConfig(raw);
      expect(!result.ok && result.error.invalidKeys).toEqual(['TURNSTILE_SECRET_KEY']);
    }
  });

  it('refuses a real secret without hostnames, which would accept tokens from any site', () => {
    const result = parseEnquiryConfig({ ...production, TURNSTILE_HOSTNAMES: ' , ' });
    expect(!result.ok && result.error.invalidKeys).toEqual(['TURNSTILE_HOSTNAMES']);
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
