import { err, ok, type Result } from '../shared/result';

/** Either exact dates, or "sometime in this month, for about this many nights". */
export type TravelDates =
  | {
      readonly kind: 'fixed';
      readonly arrive: string;
      readonly leave: string;
      readonly nights: number;
    }
  | { readonly kind: 'flexible'; readonly month: string; readonly nights: number };

export type TravelDatesInput =
  | { readonly kind: 'fixed'; readonly arrive: string; readonly leave: string }
  | { readonly kind: 'flexible'; readonly month: string; readonly nights: number };

export const DATE_LIMITS = {
  maxNights: 60,
  maxDaysAhead: 730,
  maxMonthsAhead: 24,
} as const;

const DAY_MS = 86_400_000;
const ISO_DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_MONTH = /^(\d{4})-(\d{2})$/;

/** Midnight UTC for a real calendar day in YYYY-MM-DD form, or undefined. */
function dayStart(value: string): number | undefined {
  const match = ISO_DAY.exec(value);
  if (match === null) return undefined;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const time = Date.UTC(year, month - 1, day);
  const date = new Date(time);
  const real =
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
  return real ? time : undefined;
}

/** Months since year 0 for a YYYY-MM value, or undefined. */
function monthIndex(value: string): number | undefined {
  const match = ISO_MONTH.exec(value);
  if (match === null) return undefined;
  const month = Number(match[2]);
  return month >= 1 && month <= 12 ? Number(match[1]) * 12 + month - 1 : undefined;
}

function fixedDates(arrive: string, leave: string, now: number): Result<TravelDates, string> {
  const start = dayStart(arrive);
  const end = dayStart(leave);
  if (start === undefined || end === undefined) return err('not_a_date');
  const today = Math.floor(now / DAY_MS) * DAY_MS;
  // One day of slack, because the visitor may be a day behind UTC.
  if (start < today - DAY_MS) return err('in_the_past');
  if (start > today + DATE_LIMITS.maxDaysAhead * DAY_MS) return err('too_far_ahead');
  const nights = Math.round((end - start) / DAY_MS);
  if (nights < 1) return err('leave_before_arrive');
  if (nights > DATE_LIMITS.maxNights) return err('too_long');
  return ok({ kind: 'fixed', arrive, leave, nights });
}

function flexibleDates(month: string, nights: number, now: number): Result<TravelDates, string> {
  const index = monthIndex(month);
  if (index === undefined) return err('not_a_month');
  const date = new Date(now);
  const current = date.getUTCFullYear() * 12 + date.getUTCMonth();
  if (index < current) return err('in_the_past');
  if (index > current + DATE_LIMITS.maxMonthsAhead) return err('too_far_ahead');
  if (!Number.isInteger(nights) || nights < 1 || nights > DATE_LIMITS.maxNights) {
    return err('nights_out_of_range');
  }
  return ok({ kind: 'flexible', month, nights });
}

/** Checks travel dates against today (UTC). The error is a reason code such as "in_the_past". */
export function parseTravelDates(
  input: TravelDatesInput,
  now: number,
): Result<TravelDates, string> {
  return input.kind === 'fixed'
    ? fixedDates(input.arrive, input.leave, now)
    : flexibleDates(input.month, input.nights, now);
}
