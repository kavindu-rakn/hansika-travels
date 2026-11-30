import { domainError, type DomainError } from '../shared/domain-error';
import { parseEmail, type Email } from '../shared/email';
import { err, ok, type Result } from '../shared/result';
import { parseTravelDates, type TravelDates, type TravelDatesInput } from './travel-dates';

/** Interests a visitor can tick. Plain words, so the owner can read them at a glance. */
export const INTERESTS = [
  'culture',
  'wildlife',
  'beaches',
  'hill-country',
  'food',
  'trains',
  'walking',
  'slow-pace',
] as const;
type Interest = (typeof INTERESTS)[number];

export const CONTACT_CHANNELS = ['email', 'whatsapp'] as const;
type ContactChannel = (typeof CONTACT_CHANNELS)[number];

export const LIMITS = {
  nameLength: 80,
  messageLength: 1000,
  places: 16,
  adults: 20,
  children: 20,
} as const;

/** What the visitor sent, structurally checked at the boundary but not yet trusted. */
export interface EnquiryDraft {
  readonly name: string;
  readonly email: string;
  readonly phone: string | null;
  readonly preferredContact: ContactChannel;
  readonly consent: boolean;
  readonly places: readonly string[];
  readonly dates: TravelDatesInput;
  readonly adults: number;
  readonly children: number;
  readonly interests: readonly string[];
  readonly message: string | null;
}

/** A trip enquiry as the business keeps it: only what is needed to plan the trip (§11.8). */
export interface Enquiry {
  readonly id: string;
  readonly reference: string;
  readonly status: 'new';
  readonly receivedAt: number;
  readonly contact: {
    readonly name: string;
    readonly email: Email;
    readonly phone: string | null;
    readonly preferredContact: ContactChannel;
  };
  readonly trip: {
    readonly places: readonly string[];
    readonly dates: TravelDates;
    readonly party: { readonly adults: number; readonly children: number };
    readonly interests: readonly Interest[];
    readonly message: string | null;
  };
}

type EnquiryField =
  | 'name'
  | 'email'
  | 'phone'
  | 'preferredContact'
  | 'consent'
  | 'places'
  | 'dates'
  | 'party'
  | 'interests'
  | 'message';

/** Why a field was refused, as a stable code that the page turns into friendly words. */
interface FieldIssue {
  readonly field: EnquiryField;
  readonly reason: string;
}

export type EnquiryValidationError = DomainError<'enquiry.invalid'> & {
  readonly issues: readonly FieldIssue[];
};

export interface EnquiryContext {
  readonly id: string;
  readonly reference: string;
  readonly now: number;
  readonly knownPlaces: ReadonlySet<string>;
}

type Check<T> = Result<T, FieldIssue>;

/** Control characters never belong in a name; a message may keep line breaks and tabs. */
const CONTROL = /\p{Cc}/u;
const CONTROL_EXCEPT_BREAKS = /[^\P{Cc}\n\t]/u;
const PHONE_SEPARATORS = /[\s().-]/g;
const E164 = /^\+[1-9]\d{7,14}$/;

/**
 * Bidirectional controls make text display differently from how it is stored (a right-to-left
 * override can disguise a name in the admin or a WhatsApp reply). No name or trip note needs them.
 * The joiners that Sinhala, Tamil and other scripts do need (ZWJ, ZWNJ) are not on this list.
 * Kept as code points so no invisible character ever sits in this file.
 */
const BIDI_CONTROLS: readonly (readonly [number, number])[] = [
  [0x061c, 0x061c], // Arabic letter mark
  [0x200e, 0x200f], // left-to-right and right-to-left marks
  [0x202a, 0x202e], // embeddings and overrides
  [0x2066, 0x2069], // isolates
];

function hasBidiControl(text: string): boolean {
  for (const character of text) {
    const point = character.codePointAt(0) ?? 0;
    if (BIDI_CONTROLS.some(([from, to]) => point >= from && point <= to)) return true;
  }
  return false;
}

const clean = (value: string): string => value.normalize('NFC').trim();
const issue = (field: EnquiryField, reason: string): Check<never> => err({ field, reason });

function checkName(raw: string): Check<string> {
  const name = clean(raw).replace(/\s+/g, ' ');
  if (name === '') return issue('name', 'required');
  if (name.length > LIMITS.nameLength) return issue('name', 'too_long');
  return CONTROL.test(name) || hasBidiControl(name)
    ? issue('name', 'invalid_characters')
    : ok(name);
}

function checkEmail(raw: string): Check<Email> {
  const email = parseEmail(raw);
  return email.ok ? email : issue('email', email.error.code.replace('email.', ''));
}

function checkPhone(raw: string | null): Check<string | null> {
  if (raw === null || clean(raw) === '') return ok(null);
  const phone = clean(raw).replace(PHONE_SEPARATORS, '');
  return E164.test(phone) ? ok(phone) : issue('phone', 'not_international');
}

function checkMessage(raw: string | null): Check<string | null> {
  if (raw === null || clean(raw) === '') return ok(null);
  const message = clean(raw).replace(/\r\n?/g, '\n');
  if (message.length > LIMITS.messageLength) return issue('message', 'too_long');
  return CONTROL_EXCEPT_BREAKS.test(message) || hasBidiControl(message)
    ? issue('message', 'invalid_characters')
    : ok(message);
}

function checkPlaces(
  places: readonly string[],
  known: ReadonlySet<string>,
): Check<readonly string[]> {
  if (places.length > LIMITS.places) return issue('places', 'too_many');
  if (new Set(places).size !== places.length) return issue('places', 'repeated');
  return places.every((place) => known.has(place)) ? ok(places) : issue('places', 'unknown');
}

function checkParty(adults: number, children: number): Check<{ adults: number; children: number }> {
  const adultsOk = Number.isInteger(adults) && adults >= 1 && adults <= LIMITS.adults;
  const childrenOk = Number.isInteger(children) && children >= 0 && children <= LIMITS.children;
  return adultsOk && childrenOk ? ok({ adults, children }) : issue('party', 'out_of_range');
}

function checkInterests(interests: readonly string[]): Check<readonly Interest[]> {
  if (new Set(interests).size !== interests.length) return issue('interests', 'repeated');
  const known = INTERESTS.filter((interest) => interests.includes(interest));
  return known.length === interests.length ? ok(known) : issue('interests', 'unknown');
}

function checkDates(input: TravelDatesInput, now: number): Check<TravelDates> {
  const dates = parseTravelDates(input, now);
  return dates.ok ? dates : issue('dates', dates.error);
}

/** Rules that span fields: consent is required, and WhatsApp needs a number to reach. */
function crossFieldIssues(draft: EnquiryDraft, phone: Check<string | null>): FieldIssue[] {
  const issues: FieldIssue[] = [];
  if (!draft.consent) issues.push({ field: 'consent', reason: 'required' });
  if (draft.preferredContact === 'whatsapp' && !(phone.ok && phone.value !== null)) {
    issues.push({ field: 'preferredContact', reason: 'needs_phone' });
  }
  return issues;
}

type Values<T> = { [K in keyof T]: T[K] extends Check<infer V> ? V : never };

/** Collects every field's problem at once, so the visitor can fix them all in one go. */
function combine<T extends Record<string, Check<unknown>>>(
  checks: T,
): Result<Values<T>, FieldIssue[]> {
  const issues: FieldIssue[] = [];
  const values: Record<string, unknown> = {};
  for (const [key, check] of Object.entries(checks)) {
    if (check.ok) values[key] = check.value;
    else issues.push(check.error);
  }
  // eslint-disable-next-line no-restricted-syntax -- every key of `checks` was copied into `values` with its checked value
  return issues.length > 0 ? err(issues) : ok(values as Values<T>);
}

/**
 * Turns a draft into an enquiry, or lists every problem. Dates are judged against `now` (UTC),
 * never the visitor's clock.
 */
export function createEnquiry(
  draft: EnquiryDraft,
  context: EnquiryContext,
): Result<Enquiry, EnquiryValidationError> {
  const phone = checkPhone(draft.phone);
  const fields = combine({
    name: checkName(draft.name),
    email: checkEmail(draft.email),
    phone,
    message: checkMessage(draft.message),
    places: checkPlaces(draft.places, context.knownPlaces),
    party: checkParty(draft.adults, draft.children),
    interests: checkInterests(draft.interests),
    dates: checkDates(draft.dates, context.now),
  });
  const issues = [...(fields.ok ? [] : fields.error), ...crossFieldIssues(draft, phone)];
  if (!fields.ok || issues.length > 0) {
    return err({ ...domainError('enquiry.invalid', 'The enquiry has fields to fix.'), issues });
  }
  const { name, email, message, places, party, interests, dates } = fields.value;
  return ok({
    id: context.id,
    reference: context.reference,
    status: 'new',
    receivedAt: context.now,
    contact: { name, email, phone: fields.value.phone, preferredContact: draft.preferredContact },
    trip: { places, dates, party, interests, message },
  });
}
