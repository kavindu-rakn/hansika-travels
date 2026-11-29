import type { LogFields, Logger, LogLevel } from '../../application/ports/logger';

const LEVEL_RANK: Readonly<Record<LogLevel, number>> = { debug: 10, info: 20, warn: 30, error: 40 };

/** Longest string value kept in a log line. Longer values are cut, never logged in full. */
const MAX_VALUE_LENGTH = 500;

const DELETE = 0x7f;
const LINE_SEPARATOR = 0x2028;
const PARAGRAPH_SEPARATOR = 0x2029;

type Sink = (line: string) => void;

/** C0 controls (including CR and LF), DEL, and the two Unicode line terminators. */
function isLineBreakingOrControl(codePoint: number): boolean {
  return (
    codePoint <= 0x1f ||
    codePoint === DELETE ||
    codePoint === LINE_SEPARATOR ||
    codePoint === PARAGRAPH_SEPARATOR
  );
}

/**
 * Neutralises a string before it reaches a log line (AGENTS.md §11.5): CR, LF and other control
 * characters are replaced so one value cannot fake a second log entry, and long values are cut.
 */
export function sanitiseLogValue(value: string): string {
  let cleaned = '';
  for (const character of value) {
    cleaned += isLineBreakingOrControl(character.codePointAt(0) ?? 0) ? ' ' : character;
  }
  return cleaned.length > MAX_VALUE_LENGTH ? `${cleaned.slice(0, MAX_VALUE_LENGTH)}...` : cleaned;
}

function sanitiseFields(fields: LogFields): LogFields {
  const out: Record<string, string | number | boolean | null> = {};
  for (const [key, value] of Object.entries(fields)) {
    out[sanitiseLogValue(key)] = typeof value === 'string' ? sanitiseLogValue(value) : value;
  }
  return out;
}

interface JsonLoggerOptions {
  readonly level: LogLevel;
  readonly base?: LogFields;
  readonly now?: () => number;
  /** Where lines go. Defaults to console.log, which Workers Logs collects. */
  readonly sink?: Sink;
}

const consoleSink: Sink = (line) => {
  console.log(line);
};

/** One JSON object per line, as Workers Logs expects. */
export function createJsonLogger(options: JsonLoggerOptions): Logger {
  const { level, base = {}, now = Date.now, sink = consoleSink } = options;
  const threshold = LEVEL_RANK[level];

  const write = (lineLevel: LogLevel, event: string, fields: LogFields = {}): void => {
    if (LEVEL_RANK[lineLevel] < threshold) return;
    const line = {
      ...sanitiseFields(base),
      ...sanitiseFields(fields),
      level: lineLevel,
      event: sanitiseLogValue(event),
      time: new Date(now()).toISOString(),
    };
    sink(JSON.stringify(line));
  };

  return {
    debug: (event, fields) => {
      write('debug', event, fields);
    },
    info: (event, fields) => {
      write('info', event, fields);
    },
    warn: (event, fields) => {
      write('warn', event, fields);
    },
    error: (event, fields) => {
      write('error', event, fields);
    },
    child: (fields) => createJsonLogger({ level, base: { ...base, ...fields }, now, sink }),
  };
}
