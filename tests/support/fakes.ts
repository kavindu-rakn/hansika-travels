import type { Clock } from '../../src/application/ports/clock';
import type {
  HumanCheck,
  HumanCheckOutcome,
  KeyedHash,
  Randomness,
} from '../../src/application/ports/guards';
import type { LogFields, Logger, LogLevel } from '../../src/application/ports/logger';

export interface LoggedLine {
  readonly level: LogLevel;
  readonly event: string;
  readonly fields: LogFields;
}

export interface SpyLogger extends Logger {
  readonly lines: readonly LoggedLine[];
  /** Every logged event and field value as one string, for "never logs X" checks. */
  text(): string;
}

/** A logger that records what it is given. Child loggers share the same record. */
export function spyLogger(lines: LoggedLine[] = [], base: LogFields = {}): SpyLogger {
  const write =
    (level: LogLevel) =>
    (event: string, fields: LogFields = {}): void => {
      lines.push({ level, event, fields: { ...base, ...fields } });
    };
  return {
    lines,
    text: () => JSON.stringify(lines),
    debug: write('debug'),
    info: write('info'),
    warn: write('warn'),
    error: write('error'),
    child: (fields) => spyLogger(lines, { ...base, ...fields }),
  };
}

export function fixedClock(now: number): Clock {
  return { now: () => now };
}

/**
 * Randomness that replays the given byte draws in order (then repeats the last one), with
 * counting UUIDs. Lets a test force a reference collision.
 */
export function scriptedRandomness(draws: readonly (readonly number[])[]): Randomness {
  let next = 0;
  let uuids = 0;
  return {
    uuid: () => `00000000-0000-4000-8000-${String(++uuids).padStart(12, '0')}`,
    bytes: (count) => {
      const draw = draws[Math.min(next, draws.length - 1)] ?? [];
      next++;
      const bytes = new Uint8Array(count);
      bytes.set(draw.slice(0, count));
      return bytes;
    },
  };
}

export interface FakeHumanCheck extends HumanCheck {
  readonly calls: readonly { token: string; remoteIp: string | null }[];
}

export function fakeHumanCheck(outcome: HumanCheckOutcome = 'passed'): FakeHumanCheck {
  const calls: { token: string; remoteIp: string | null }[] = [];
  return {
    calls,
    verify: (token, remoteIp) => {
      calls.push({ token, remoteIp });
      return Promise.resolve(outcome);
    },
  };
}

/** A readable stand-in for the HMAC: enough to prove the raw value is not what gets used. */
export const fakeHasher: KeyedHash = {
  hash: (value) => Promise.resolve(`hashed(${value.length.toString()})`),
};
