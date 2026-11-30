import { CALLING_CODES } from '../content/calling-codes';

/**
 * The phone field (ADR-0026): one number box with the country picked beside it, as a flag and
 * its calling code. This turns the two into one international number. The server still checks
 * the result (E.164); this only saves the visitor a round trip. No DOM here, so it is unit tested.
 */

export interface CallingCode {
  /** ISO 3166 region, such as "LK"; also names the flag file. */
  readonly region: string;
  /** The region's English name, such as "Sri Lanka". */
  readonly name: string;
  readonly code: string;
  /** Dialled before a number at home and dropped from abroad (the UK's 0); '' if none. */
  readonly nationalPrefix: string;
  /** True for the region that owns a code several share: the US for +1, the UK for +44. */
  readonly main: boolean;
  /** What the search box matches against, folded: the name, the region code and other names. */
  readonly search: string;
}

export type PhoneResult =
  | { readonly ok: true; readonly value: string | null; readonly shown: string | null }
  | { readonly ok: false; readonly reason: 'needs_country' | 'not_international' };

const SEPARATORS = /[\s().-]/g;
const E164 = /^\+[1-9]\d{6,14}$/;
const INTERNATIONAL = /^(\+|00)/;

/**
 * Names visitors may type that the English list spells differently, so searching finds them.
 * Search keys only: the list still shows the standard (CLDR) name.
 */
const OTHER_NAMES: Readonly<Record<string, string>> = {
  AE: 'uae',
  CI: 'ivory coast',
  GB: 'uk britain great britain england scotland wales',
  NL: 'holland',
  PS: 'palestine',
  SZ: 'swaziland',
  TL: 'east timor',
  TR: 'turkey',
  US: 'usa america',
};

/** Lower case without accents, so "cote" finds Côte d'Ivoire and "turkiye" finds Türkiye. */
export function fold(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
}

/** Every region's entry, named in English and sorted by name. `nameOf` turns "LK" into a name. */
export function callingCodeOptions(nameOf: (region: string) => string | undefined): CallingCode[] {
  const collator = new Intl.Collator('en');
  return CALLING_CODES.map(([region, code, nationalPrefix, main]) => {
    const name = nameOf(region) ?? region;
    const search = fold([name, region, OTHER_NAMES[region] ?? ''].join(' '));
    return { region, name, code, nationalPrefix, main, search };
  }).sort((a, b) => collator.compare(a.name, b.name));
}

/**
 * Whether an entry answers what was typed in the search box: the start of its name or of any
 * word in it ("lanka"), its region code ("lk"), another name ("uk"), or its calling code ("+94").
 */
export function matchesSearch(option: CallingCode, query: string): boolean {
  const typed = fold(query).replace(/\s+/g, ' ');
  if (typed === '') return true;
  const digits = /^\+?\s*(\d{1,3})$/.exec(typed)?.[1];
  if (digits !== undefined) return option.code.startsWith(digits);
  return (
    option.search.startsWith(typed) ||
    option.search.split(/[^\p{L}\p{N}]+/u).some((word) => word.startsWith(typed)) ||
    option.search.includes(` ${typed}`)
  );
}

/**
 * The country of a number typed or autofilled with its code ("+44 7700 900123", "0044…"), and
 * the rest of the number. Calling codes never start with another code, so the first match wins.
 * Several regions share some codes: the one already picked stays if it has the code, otherwise
 * the code's main region is used.
 */
export function countryOfNumber(
  numberText: string,
  options: readonly CallingCode[],
  picked?: string,
): { readonly country: CallingCode; readonly national: string } | undefined {
  const compact = numberText.trim().replace(SEPARATORS, '');
  if (!INTERNATIONAL.test(compact)) return undefined;
  const digits = compact.replace(INTERNATIONAL, '');
  if (!/^\d+$/.test(digits)) return undefined;
  for (let length = 1; length <= 3; length++) {
    const code = digits.slice(0, length);
    const sharing = options.filter((option) => option.code === code);
    const country =
      sharing.find((option) => option.region === picked) ??
      sharing.find((option) => option.main) ??
      sharing[0];
    if (country !== undefined) return { country, national: digits.slice(length) };
  }
  return undefined;
}

function fromNational(country: CallingCode, digits: string): { value: string; shown: string } {
  const prefix = country.nationalPrefix;
  const national =
    prefix !== '' && digits.startsWith(prefix) ? digits.slice(prefix.length) : digits;
  return { value: `+${country.code}${national}`, shown: `+${country.code} ${national}` };
}

/**
 * The visitor's number in international form. A number that starts with + or 00 is already
 * international and the country is not needed; otherwise the picked country's code goes in
 * front and its national prefix comes off.
 */
export function internationalNumber(
  country: CallingCode | undefined,
  numberText: string,
): PhoneResult {
  const compact = numberText.trim().replace(SEPARATORS, '');
  if (compact === '') return { ok: true, value: null, shown: null };
  let result: { value: string; shown: string };
  if (INTERNATIONAL.test(compact)) {
    const value = `+${compact.replace(INTERNATIONAL, '')}`;
    result = { value, shown: value };
  } else {
    if (country === undefined) return { ok: false, reason: 'needs_country' };
    result = fromNational(country, compact);
  }
  return E164.test(result.value)
    ? { ok: true, ...result }
    : { ok: false, reason: 'not_international' };
}
