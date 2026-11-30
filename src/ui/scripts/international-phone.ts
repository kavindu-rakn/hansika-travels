import { CALLING_CODES } from '../content/calling-codes';

/**
 * The phone field's country picker (ADR-0026): visitors type their country to find its calling
 * code, then their number as they would dial it at home. This turns the two into one
 * international number. The server still checks the result (E.164); this only saves a round trip.
 */

export interface CallingCode {
  /** What the datalist shows and the field holds once picked, such as "Sri Lanka (+94)". */
  readonly label: string;
  readonly code: string;
  /** Dialled before a number at home and dropped from abroad (the UK's 0); '' if none. */
  readonly nationalPrefix: string;
}

export type PhoneResult =
  | { readonly ok: true; readonly value: string | null; readonly shown: string | null }
  | { readonly ok: false; readonly reason: 'needs_country' | 'not_international' };

const SEPARATORS = /[\s().-]/g;
const E164 = /^\+[1-9]\d{6,14}$/;
const TYPED_CODE = /^\(?\+?(\d{1,3})\)?$/;

/** Every region's entry, named in English and sorted by name. `nameOf` turns "LK" into a name. */
export function callingCodeOptions(nameOf: (region: string) => string | undefined): CallingCode[] {
  const collator = new Intl.Collator('en');
  return CALLING_CODES.map(([region, code, nationalPrefix]) => ({
    label: `${nameOf(region) ?? region} (+${code})`,
    code,
    nationalPrefix,
  })).sort((a, b) => collator.compare(a.label, b.label));
}

/**
 * What the country field means: an entry picked from the list, a code typed on its own ("+94",
 * "94"), or the start of exactly one country's name ("sri l"). Anything else is undefined.
 */
export function resolveCountry(
  text: string,
  options: readonly CallingCode[],
): CallingCode | undefined {
  const typed = text.trim().toLowerCase();
  if (typed === '') return undefined;
  const exact = options.find((option) => option.label.toLowerCase() === typed);
  if (exact !== undefined) return exact;
  const code = TYPED_CODE.exec(typed.replace(/\s/g, ''))?.[1];
  if (code !== undefined) return options.find((option) => option.code === code);
  const named = options.filter((option) => option.label.toLowerCase().startsWith(typed));
  return named.length === 1 ? named[0] : undefined;
}

function fromNational(country: CallingCode, digits: string): { value: string; shown: string } {
  const prefix = country.nationalPrefix;
  const national =
    prefix !== '' && digits.startsWith(prefix) ? digits.slice(prefix.length) : digits;
  return { value: `+${country.code}${national}`, shown: `+${country.code} ${national}` };
}

/**
 * The visitor's number in international form. A number that starts with + or 00 is already
 * international and the country is not needed (browser autofill fills it this way); otherwise
 * the country's code goes in front and its national prefix comes off.
 */
export function internationalNumber(
  countryText: string,
  numberText: string,
  options: readonly CallingCode[],
): PhoneResult {
  const compact = numberText.trim().replace(SEPARATORS, '');
  if (compact === '') return { ok: true, value: null, shown: null };
  let result: { value: string; shown: string };
  if (compact.startsWith('+') || compact.startsWith('00')) {
    const value = `+${compact.replace(/^(\+|00)/, '')}`;
    result = { value, shown: value };
  } else {
    const country = resolveCountry(countryText, options);
    if (country === undefined) return { ok: false, reason: 'needs_country' };
    result = fromNational(country, compact);
  }
  return E164.test(result.value)
    ? { ok: true, ...result }
    : { ok: false, reason: 'not_international' };
}
