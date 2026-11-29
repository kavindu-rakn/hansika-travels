export const LOG_LEVELS = ['debug', 'info', 'warn', 'error'] as const;

export type LogLevel = (typeof LOG_LEVELS)[number];

/**
 * Structured log fields. Values are scalars only, so a log line can never carry a nested blob of
 * request data by accident. Never put personal data or secrets here (AGENTS.md §11.8).
 */
export type LogFields = Readonly<Record<string, string | number | boolean | null>>;

/**
 * Structured logging port (AGENTS.md §10.4). `event` is a fixed, code-defined name such as
 * `http.request.failed`, never user input, so it cannot be used to forge log lines.
 */
export interface Logger {
  debug(event: string, fields?: LogFields): void;
  info(event: string, fields?: LogFields): void;
  warn(event: string, fields?: LogFields): void;
  error(event: string, fields?: LogFields): void;
  /** A logger that adds `fields` to every line, for example the request's correlation ID. */
  child(fields: LogFields): Logger;
}
