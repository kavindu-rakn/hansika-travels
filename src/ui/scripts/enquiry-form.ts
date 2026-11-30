import { createRoadGraph } from '../../domain/journey/road-graph';
import { AIRPORT, PLACES } from '../map/places';
import { planRoundTrip } from '../../domain/journey/round-trip';
import { siteCopy } from '../content/site-copy';
import { ROAD_NETWORK } from '../map/roads';
import { internationalNumber, type CallingCode, type PhoneResult } from './international-phone';

/**
 * The trip enquiry form (AGENTS.md §6, slice 1b): three steps after the map, Turnstile on the
 * last one, and the ticket confirmation. The server is the authority; checks here only save the
 * visitor a round trip. Every failure keeps their answers and offers another way to reach us.
 */

const copy = siteCopy.enquiry;
const TURNSTILE_SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
const STEP_OF_FIELD: Readonly<Record<string, number>> = {
  dates: 1,
  party: 2,
  interests: 2,
  name: 3,
  email: 3,
  phone: 3,
  phoneCountry: 3,
  preferredContact: 3,
  message: 3,
  consent: 3,
};
const DAY_MS = 86_400_000;

interface TurnstileApi {
  render(container: HTMLElement, options: Record<string, unknown>): string;
  reset(widgetId: string): void;
}

interface State {
  step: number;
  idempotencyKey: string;
  firstTouch: number | undefined;
  token: string | null;
  widgetId: string | null;
  sending: boolean;
  /** The visitor pressed Send before the person check finished: send as soon as it does. */
  queued: boolean;
}

interface Issue {
  readonly field: string;
  readonly reason: string;
}

const nameOf = new Map(PLACES.map((place) => [place.id, place.name]));

function turnstile(): TurnstileApi | undefined {
  // The script defines a global; read it without trusting its shape beyond what we call.
  const api: unknown = Reflect.get(window, 'turnstile');
  if (typeof api !== 'object' || api === null || !('render' in api)) return undefined;
  // eslint-disable-next-line no-restricted-syntax -- narrowed above to an object with render(); Turnstile publishes no types to import
  return api as TurnstileApi;
}

function inputNamed(form: HTMLFormElement, name: string): HTMLInputElement | null {
  return form.querySelector<HTMLInputElement>(`[name="${name}"]`);
}

function value(form: HTMLFormElement, name: string): string {
  return inputNamed(form, name)?.value.trim() ?? '';
}

function checked(form: HTMLFormElement, name: string): string[] {
  return [...form.querySelectorAll<HTMLInputElement>(`[name="${name}"]:checked`)].map(
    (input) => input.value,
  );
}

function pickedPlaces(): string[] {
  return [...document.querySelectorAll<HTMLInputElement>('#plan input[name="place"]:checked')].map(
    (box) => box.value,
  );
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

/* ---------- errors ---------- */

function setError(form: HTMLFormElement, name: string, message: string): void {
  const slot = form.querySelector<HTMLElement>(`[data-error-for="${name}"]`);
  if (slot !== null) {
    slot.textContent = message;
    slot.hidden = false;
  }
  form.querySelectorAll(`[aria-describedby~="err-${name}"]`).forEach((input) => {
    input.setAttribute('aria-invalid', 'true');
  });
}

function clearErrors(form: HTMLFormElement): void {
  form.querySelectorAll<HTMLElement>('[data-error-for]').forEach((slot) => {
    slot.hidden = true;
    slot.textContent = '';
  });
  form.querySelectorAll('[aria-invalid]').forEach((input) => {
    input.removeAttribute('aria-invalid');
  });
}

function messageFor(issue: Issue): string {
  const errors = copy.errors;
  const byReason: Readonly<Record<string, string>> = {
    required: issue.field === 'consent' ? errors.consent : errors.required,
    empty: errors.required,
    invalid: errors.email,
    too_long: issue.field === 'dates' ? errors.tooLong : errors.generic,
    not_international: errors.phone,
    needs_country: errors.needsCountry,
    needs_phone: errors.needsPhone,
    in_the_past: errors.pastDate,
    too_far_ahead: errors.tooFar,
    leave_before_arrive: errors.leaveBeforeArrive,
    nights_out_of_range: errors.nights,
    out_of_range: errors.party,
  };
  return byReason[issue.reason] ?? errors.generic;
}

/* ---------- local checks, per step ---------- */

const datesIssue = (reason: string): Issue[] => [{ field: 'dates', reason }];

function checkFlexible(form: HTMLFormElement): Issue[] {
  const nights = Number(value(form, 'nights'));
  if (value(form, 'month') === '') return datesIssue('required');
  return Number.isInteger(nights) && nights >= 1 && nights <= 60
    ? []
    : datesIssue('nights_out_of_range');
}

function checkFixed(form: HTMLFormElement): Issue[] {
  const [arrive, leave] = [value(form, 'arrive'), value(form, 'leave')];
  if (arrive === '' || leave === '') return datesIssue('required');
  if (arrive < todayIso()) return datesIssue('in_the_past');
  if (leave <= arrive) return datesIssue('leave_before_arrive');
  const nights = (Date.parse(leave) - Date.parse(arrive)) / DAY_MS;
  return nights > 60 ? datesIssue('too_long') : [];
}

function checkWhen(form: HTMLFormElement): Issue[] {
  return checked(form, 'dateKind')[0] === 'flexible' ? checkFlexible(form) : checkFixed(form);
}

function checkWho(form: HTMLFormElement): Issue[] {
  const adults = Number(value(form, 'adults'));
  const children = Number(value(form, 'children'));
  const fine =
    Number.isInteger(adults) &&
    adults >= 1 &&
    adults <= 20 &&
    Number.isInteger(children) &&
    children >= 0 &&
    children <= 20;
  return fine ? [] : [{ field: 'party', reason: 'out_of_range' }];
}

function checkEmail(form: HTMLFormElement): Issue[] {
  const email = inputNamed(form, 'email');
  if (email === null || email.value.trim() === '') return [{ field: 'email', reason: 'empty' }];
  return email.validity.valid ? [] : [{ field: 'email', reason: 'invalid' }];
}

/** The country list as the page rendered it (built from the same data at prerender). */
function callingCodes(): CallingCode[] {
  return [...document.querySelectorAll<HTMLOptionElement>('#calling-codes option')].map(
    (option) => ({
      label: option.value,
      code: option.dataset.code ?? '',
      nationalPrefix: option.dataset.prefix ?? '',
    }),
  );
}

function phoneNumber(form: HTMLFormElement): PhoneResult {
  return internationalNumber(value(form, 'phoneCountry'), value(form, 'phone'), callingCodes());
}

/** Shows the number we will use, so a visitor can catch a wrong country or a stray digit. */
function syncPhonePreview(form: HTMLFormElement): void {
  const preview = form.querySelector<HTMLElement>('[data-phone-preview]');
  if (preview === null) return;
  const phone = phoneNumber(form);
  const shown = phone.ok ? phone.shown : null;
  preview.textContent = shown === null ? '' : copy.contact.phonePreview(shown);
  preview.hidden = shown === null;
}

/** The international number, or what was typed if it could not be made one (the server says why). */
function sendablePhone(form: HTMLFormElement): string | null {
  const phone = phoneNumber(form);
  return phone.ok ? phone.value : value(form, 'phone') || null;
}

function checkPhone(form: HTMLFormElement): Issue[] {
  const phone = phoneNumber(form);
  if (!phone.ok) {
    const field = phone.reason === 'needs_country' ? 'phoneCountry' : 'phone';
    return [{ field, reason: phone.reason }];
  }
  const wantsWhatsapp = checked(form, 'preferredContact')[0] === 'whatsapp';
  return wantsWhatsapp && phone.value === null
    ? [{ field: 'preferredContact', reason: 'needs_phone' }]
    : [];
}

function checkContact(form: HTMLFormElement): Issue[] {
  return [
    ...(value(form, 'name') === '' ? [{ field: 'name', reason: 'required' }] : []),
    ...checkEmail(form),
    ...checkPhone(form),
    ...(inputNamed(form, 'consent')?.checked === true
      ? []
      : [{ field: 'consent', reason: 'required' }]),
  ];
}

const CHECKS: readonly ((form: HTMLFormElement) => Issue[])[] = [checkWhen, checkWho, checkContact];

function showIssues(form: HTMLFormElement, issues: readonly Issue[]): void {
  clearErrors(form);
  for (const issue of issues) setError(form, issue.field, messageFor(issue));
  form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
}

/* ---------- steps ---------- */

function showStep(form: HTMLFormElement, state: State, step: number): void {
  state.step = step;
  form.querySelectorAll<HTMLElement>('[data-step]').forEach((fieldset) => {
    fieldset.hidden = fieldset.dataset.step !== String(step);
  });
}

function goToStep(form: HTMLFormElement, state: State, step: number): void {
  showStep(form, state, step);
  form
    .querySelector<HTMLElement>(`[data-step="${String(step)}"] legend`)
    ?.scrollIntoView({ block: 'nearest' });
  form
    .querySelector<HTMLElement>(`[data-step="${String(step)}"] input:not([type="hidden"])`)
    ?.focus();
  if (step === 3) loadHumanCheck(form, state);
}

function syncDateKind(form: HTMLFormElement): void {
  const flexible = checked(form, 'dateKind')[0] === 'flexible';
  form.querySelectorAll<HTMLElement>('[data-when]').forEach((row) => {
    row.hidden = row.dataset.when !== (flexible ? 'flexible' : 'fixed');
  });
}

function syncPlaces(form: HTMLFormElement): void {
  const summary = form.querySelector('[data-places-summary]');
  const names = pickedPlaces().map((id) => nameOf.get(id) ?? id);
  if (summary !== null) summary.textContent = names.length === 0 ? copy.noPlaces : names.join(', ');
}

/* ---------- Turnstile, loaded only when the visitor reaches the last step ---------- */

function loadHumanCheck(form: HTMLFormElement, state: State): void {
  const container = form.querySelector<HTMLElement>('[data-turnstile]');
  if (container === null || state.widgetId !== null) return;
  const render = (): void => {
    const api = turnstile();
    if (api === undefined || state.widgetId !== null) return;
    state.widgetId = api.render(container, {
      sitekey: form.dataset.sitekey,
      action: 'enquiry',
      theme: 'light',
      callback: (token: string) => {
        state.token = token;
        if (state.queued) void send(form, state);
      },
      'expired-callback': () => {
        state.token = null;
      },
      'error-callback': () => {
        state.token = null;
        if (state.queued) setStatus(form, copy.errors.humanCheck);
        state.queued = false;
      },
    });
  };
  if (turnstile() !== undefined) {
    render();
    return;
  }
  const script = document.createElement('script');
  script.src = TURNSTILE_SCRIPT;
  script.async = true;
  script.addEventListener('load', render);
  document.head.appendChild(script);
}

function resetHumanCheck(state: State): void {
  state.token = null;
  if (state.widgetId !== null) turnstile()?.reset(state.widgetId);
}

/* ---------- sending ---------- */

function payload(form: HTMLFormElement, state: State): unknown {
  const flexible = checked(form, 'dateKind')[0] === 'flexible';
  const firstTouch = state.firstTouch ?? performance.now();
  return {
    idempotencyKey: state.idempotencyKey,
    humanToken: state.token,
    website: value(form, 'website'),
    fillMs: Math.round(performance.now() - firstTouch),
    trip: {
      places: pickedPlaces(),
      dates: flexible
        ? { kind: 'flexible', month: value(form, 'month'), nights: Number(value(form, 'nights')) }
        : { kind: 'fixed', arrive: value(form, 'arrive'), leave: value(form, 'leave') },
      adults: Number(value(form, 'adults')),
      children: Number(value(form, 'children')),
      interests: checked(form, 'interests'),
      message: value(form, 'message') || null,
    },
    contact: {
      name: value(form, 'name'),
      email: value(form, 'email'),
      phone: sendablePhone(form),
      preferredContact: checked(form, 'preferredContact')[0] ?? 'email',
      consent: inputNamed(form, 'consent')?.checked === true,
    },
  };
}

const isRecord = (input: unknown): input is Record<string, unknown> =>
  typeof input === 'object' && input !== null;

function issuesFrom(body: unknown): Issue[] {
  const issues = isRecord(body) ? body.issues : undefined;
  if (!Array.isArray(issues)) return [];
  return issues.filter(
    (issue): issue is Issue =>
      isRecord(issue) && typeof issue.field === 'string' && typeof issue.reason === 'string',
  );
}

function setStatus(form: HTMLFormElement, ...parts: (string | HTMLElement)[]): void {
  const status = form.querySelector<HTMLElement>('[data-status]');
  if (status === null) return;
  status.replaceChildren();
  for (const part of parts)
    status.appendChild(typeof part === 'string' ? document.createTextNode(part) : part);
  status.hidden = parts.length === 0;
}

/** The visitor's own answers as plain lines, so an emailed enquiry loses nothing. */
function tripSummary(form: HTMLFormElement): string {
  const lines = copy.emailTrip;
  const places = pickedPlaces().map((id) => nameOf.get(id) ?? id);
  const flexible = checked(form, 'dateKind')[0] === 'flexible';
  const interests = [...form.querySelectorAll<HTMLInputElement>('[name="interests"]:checked')].map(
    (box) => box.parentElement?.textContent.trim() ?? box.value,
  );
  return [
    `${lines.places}: ${places.join(', ') || lines.openToIdeas}`,
    `${lines.dates}: ${
      flexible
        ? lines.roughly(value(form, 'month'), value(form, 'nights'))
        : lines.between(value(form, 'arrive'), value(form, 'leave'))
    }`,
    `${lines.party}: ${lines.people(value(form, 'adults'), value(form, 'children'))}`,
    `${lines.interests}: ${interests.join(', ') || lines.openToIdeas}`,
    `${lines.message}: ${value(form, 'message') || '-'}`,
  ].join('\n');
}

/**
 * Whenever sending fails, say why and offer email with the trip already written (and WhatsApp
 * once a number is set), so a visitor is never left with nowhere to go (AGENTS.md §5).
 */
function fallback(form: HTMLFormElement, reason: string): void {
  const email = form.dataset.email ?? '';
  const link = document.createElement('a');
  link.href = `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(copy.emailTrip.subject)}&body=${encodeURIComponent(tripSummary(form))}`;
  link.textContent = `${copy.errors.emailUs} (${email})`;
  const lines: (string | HTMLElement)[] = [reason, ' ', link];
  if ((form.dataset.whatsapp ?? '') === '') lines.push(' ', copy.errors.whatsappDemo);
  setStatus(form, ...lines);
}

function handleFailure(form: HTMLFormElement, state: State, status: number, body: unknown): void {
  if (status === 400 && issuesFrom(body).length > 0) {
    const issues = issuesFrom(body);
    const step = Math.min(...issues.map((issue) => STEP_OF_FIELD[issue.field] ?? 3));
    showStep(form, state, step);
    showIssues(form, issues);
    return;
  }
  resetHumanCheck(state);
  const reasons: Readonly<Record<number, string>> = {
    403: copy.errors.humanCheck,
    429: copy.errors.rateLimited,
  };
  fallback(form, reasons[status] ?? copy.errors.unavailable);
}

async function send(form: HTMLFormElement, state: State): Promise<void> {
  state.sending = true;
  state.queued = false;
  const button = form.querySelector<HTMLButtonElement>('[data-send]');
  if (button !== null) [button.disabled, button.textContent] = [true, copy.sending];
  try {
    const response = await fetch('/api/enquiries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload(form, state)),
    });
    const body: unknown = await response.json().catch(() => null);
    const reference =
      isRecord(body) && typeof body.reference === 'string' ? body.reference : undefined;
    // Only an explicit `kept: false` (the public demo) drops the promise of a reply.
    const kept = !(isRecord(body) && body.kept === false);
    if (response.ok && reference !== undefined) showTicket(form, state, { reference, kept });
    else handleFailure(form, state, response.status, body);
  } catch {
    resetHumanCheck(state);
    fallback(form, copy.errors.unavailable);
  } finally {
    state.sending = false;
    if (button !== null) [button.disabled, button.textContent] = [false, copy.send];
  }
}

/* ---------- the ticket ---------- */

function routeText(places: readonly string[]): string | undefined {
  const graph = createRoadGraph(ROAD_NETWORK);
  const trip =
    graph.ok && places.length > 0 ? planRoundTrip(graph.value, AIRPORT.id, places) : undefined;
  if (!trip?.ok) return undefined;
  return [AIRPORT.name, ...trip.value.stops.map((id) => nameOf.get(id) ?? id), AIRPORT.name].join(
    ' → ',
  );
}

interface Received {
  readonly reference: string;
  /** False on the public demo, which keeps nothing (ADR-0024). */
  readonly kept: boolean;
}

function fillTicket(done: HTMLElement, received: Received): void {
  const stops = routeText(pickedPlaces());
  const texts: readonly (readonly [string, string])[] = [
    ['[data-ticket-kicker]', received.kept ? copy.ticket.kicker : copy.ticket.demoKicker],
    [
      '[data-ticket-title]',
      stops === undefined ? copy.ticket.flexibleHeading : copy.ticket.heading,
    ],
    ['[data-ticket-stops]', stops ?? ''],
    ['[data-ticket-message]', received.kept ? copy.ticket.sent : copy.ticket.notKept],
    ['[data-ticket-reference]', received.reference],
  ];
  for (const [selector, text] of texts) {
    const element = done.querySelector(selector);
    if (element !== null) element.textContent = text;
  }
}

function showTicket(form: HTMLFormElement, state: State, received: Received): void {
  const done = document.querySelector<HTMLElement>('[data-done]');
  const ticket = document.querySelector<HTMLElement>('[data-ticket]');
  if (done === null || ticket === null) return;
  fillTicket(done, received);
  setStatus(form);
  form.hidden = true;
  ticket.classList.remove('is-torn');
  done.hidden = false;
  done.focus();
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.setTimeout(
    () => {
      ticket.classList.add('is-torn');
    },
    reduceMotion ? 0 : 500,
  );
  resetHumanCheck(state);
  state.idempotencyKey = crypto.randomUUID();
}

function copyReference(): void {
  const code = document.querySelector<HTMLElement>('[data-ticket-reference]');
  const status = document.querySelector('[data-copy-status]');
  if (code === null || status === null) return;
  const selectIt = (): void => {
    const range = document.createRange();
    range.selectNodeContents(code);
    window.getSelection()?.removeAllRanges();
    window.getSelection()?.addRange(range);
    status.textContent = copy.ticket.copyFallback;
  };
  navigator.clipboard.writeText(code.textContent).then(() => {
    status.textContent = copy.ticket.copied;
  }, selectIt);
}

function startAgain(form: HTMLFormElement, state: State): void {
  form.reset();
  clearErrors(form);
  syncDateKind(form);
  syncPlaces(form);
  syncPhonePreview(form);
  form.hidden = false;
  const done = document.querySelector<HTMLElement>('[data-done]');
  if (done !== null) done.hidden = true;
  state.firstTouch = undefined;
  goToStep(form, state, 1);
}

/* ---------- wiring ---------- */

function wireSteps(form: HTMLFormElement, state: State): void {
  form.querySelectorAll('[data-next]').forEach((button) => {
    button.addEventListener('click', () => {
      const issues = CHECKS[state.step - 1]?.(form) ?? [];
      showIssues(form, issues);
      if (issues.length === 0) goToStep(form, state, state.step + 1);
    });
  });
  form.querySelectorAll('[data-back]').forEach((button) => {
    button.addEventListener('click', () => {
      clearErrors(form);
      goToStep(form, state, state.step - 1);
    });
  });
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const issues = checkContact(form);
    showIssues(form, issues);
    if (issues.length > 0 || state.sending) return;
    if (state.token !== null) {
      void send(form, state);
      return;
    }
    state.queued = true;
    setStatus(form, copy.errors.waitForCheck);
  });
}

/**
 * Keeps the derived parts of the form in step with what the visitor types. Any edit also makes
 * it a different enquiry, so a resend after a lost reply is never mistaken for a repeat of the
 * earlier answers; a double click, with no edit between, still counts once.
 */
function watchEdits(form: HTMLFormElement, state: State): void {
  const freshKey = (): void => {
    state.idempotencyKey = crypto.randomUUID();
  };
  form.addEventListener('input', () => {
    freshKey();
    syncPhonePreview(form);
  });
  form.addEventListener('change', () => {
    freshKey();
    syncDateKind(form);
  });
  document.addEventListener('change', (event) => {
    if (!(event.target instanceof HTMLInputElement) || event.target.name !== 'place') return;
    freshKey();
    syncPlaces(form);
  });
}

export function initEnquiryForm(): void {
  const form = document.querySelector<HTMLFormElement>('[data-enquiry-form]');
  if (form === null) return;
  const state: State = {
    step: 1,
    idempotencyKey: crypto.randomUUID(),
    firstTouch: undefined,
    token: null,
    widgetId: null,
    sending: false,
    queued: false,
  };
  for (const name of ['arrive', 'leave']) inputNamed(form, name)?.setAttribute('min', todayIso());
  inputNamed(form, 'month')?.setAttribute('min', todayIso().slice(0, 7));
  form.addEventListener('focusin', () => {
    state.firstTouch ??= performance.now();
  });
  watchEdits(form, state);
  wireSteps(form, state);
  document.querySelector('[data-copy-reference]')?.addEventListener('click', copyReference);
  document.querySelector('[data-again]')?.addEventListener('click', () => {
    startAgain(form, state);
  });
  syncDateKind(form);
  syncPlaces(form);
  showStep(form, state, 1);
}
