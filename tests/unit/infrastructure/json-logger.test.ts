import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  createJsonLogger,
  sanitiseLogValue,
} from '../../../src/infrastructure/logging/json-logger';
import { hostileString } from '../../support/arbitraries';

function capture(level: 'debug' | 'info' | 'warn' | 'error' = 'debug') {
  const lines: string[] = [];
  const logger = createJsonLogger({
    level,
    now: () => 0,
    sink: (line) => lines.push(line),
    base: { requestId: 'r-1' },
  });
  return { logger, lines, parsed: () => lines.map((line): unknown => JSON.parse(line)) };
}

describe('sanitiseLogValue', () => {
  it('replaces CR, LF and Unicode line terminators so one value cannot forge a second log line', () => {
    expect(sanitiseLogValue('ok\r\n{"level":"error","event":"forged"}')).toBe(
      'ok  {"level":"error","event":"forged"}',
    );
    expect(sanitiseLogValue('a\u2028b\u2029c\u0000d\u007fe')).toBe('a b c d e');
  });

  it('cuts very long values', () => {
    expect(sanitiseLogValue('x'.repeat(2_000))).toHaveLength(503);
  });

  it('never lets a line break through, whatever the input', () => {
    fc.assert(
      fc.property(hostileString(), (raw) => {
        expect(sanitiseLogValue(raw)).not.toMatch(/[\r\n\u2028\u2029]/);
      }),
    );
  });
});

describe('createJsonLogger', () => {
  it('writes one JSON object per line with base fields, level, event and time', () => {
    const { logger, parsed } = capture();
    logger.info('http.request.completed', { status: 200 });
    expect(parsed()).toEqual([
      {
        requestId: 'r-1',
        status: 200,
        level: 'info',
        event: 'http.request.completed',
        time: '1970-01-01T00:00:00.000Z',
      },
    ]);
  });

  it('drops lines below the configured level', () => {
    const { logger, lines } = capture('warn');
    logger.debug('a');
    logger.info('b');
    logger.warn('c');
    logger.error('d');
    expect(lines).toHaveLength(2);
  });

  it('lets fields not override level, event or time', () => {
    const { logger, parsed } = capture();
    logger.error('real.event', { level: 'debug', event: 'fake', time: 'never' });
    expect(parsed()[0]).toMatchObject({
      level: 'error',
      event: 'real.event',
      time: '1970-01-01T00:00:00.000Z',
    });
  });

  it('child loggers carry the parent fields plus their own', () => {
    const { logger, parsed } = capture();
    logger.child({ useCase: 'SubmitEnquiry' }).debug('started');
    expect(parsed()[0]).toMatchObject({
      requestId: 'r-1',
      useCase: 'SubmitEnquiry',
      event: 'started',
    });
  });
});
