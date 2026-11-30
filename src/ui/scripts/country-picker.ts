import { siteCopy } from '../content/site-copy';
import { countryOfNumber, matchesSearch, type CallingCode } from './international-phone';

/**
 * The country part of the phone field (ADR-0026): a button showing the picked flag and code that
 * opens a search box over the country list. The search box is a combobox that owns the listbox,
 * so arrow keys move through the countries while typing narrows them, Enter picks one and Escape
 * closes. Picking hands focus to the number, which is what a visitor types next.
 */

const copy = siteCopy.enquiry.contact;

interface Picker {
  readonly root: HTMLElement;
  readonly button: HTMLButtonElement;
  readonly panel: HTMLElement;
  readonly search: HTMLInputElement;
  readonly none: HTMLElement;
  readonly value: HTMLInputElement;
  readonly number: HTMLInputElement;
  readonly options: readonly HTMLElement[];
}

/** An entry as the page rendered it (built at prerender from the same data). */
function callingCodeOf(option: HTMLElement): CallingCode {
  const data = option.dataset;
  return {
    region: data.region ?? '',
    name: option.querySelector('.name')?.textContent ?? '',
    code: data.code ?? '',
    nationalPrefix: data.prefix ?? '',
    main: data.main === 'true',
    search: data.search ?? '',
  };
}

/** The country picked in the phone field, if any. */
export function pickedCountry(scope: Element): CallingCode | undefined {
  const region = scope.querySelector<HTMLInputElement>('[data-country-value]')?.value ?? '';
  const option = region === '' ? null : scope.querySelector<HTMLElement>(`#country-${region}`);
  return option === null ? undefined : callingCodeOf(option);
}

function pickerIn(root: HTMLElement): Picker | undefined {
  const button = root.querySelector<HTMLButtonElement>('[data-country-button]');
  const panel = root.querySelector<HTMLElement>('[data-country-panel]');
  const search = root.querySelector<HTMLInputElement>('[data-country-search]');
  const none = root.querySelector<HTMLElement>('[data-country-none]');
  const value = root.querySelector<HTMLInputElement>('[data-country-value]');
  const number = root.querySelector<HTMLInputElement>('input[type="tel"]');
  if (!button || !panel || !search || !none || !value || !number) return undefined;
  const options = [...root.querySelectorAll<HTMLElement>('[role="option"]')];
  return { root, button, panel, search, none, value, number, options };
}

const isOpen = (picker: Picker): boolean => !picker.panel.hidden;
const visible = (picker: Picker): HTMLElement[] =>
  picker.options.filter((option) => !option.hidden);

function setActive(picker: Picker, option: HTMLElement | undefined): void {
  for (const each of picker.options) each.classList.toggle('is-active', each === option);
  if (option === undefined) {
    picker.search.removeAttribute('aria-activedescendant');
    return;
  }
  picker.search.setAttribute('aria-activedescendant', option.id);
  option.scrollIntoView({ block: 'nearest' });
}

function filter(picker: Picker, query: string): void {
  for (const option of picker.options) option.hidden = !matchesSearch(callingCodeOf(option), query);
  const shown = visible(picker);
  picker.none.hidden = shown.length > 0;
  setActive(picker, shown[0]);
}

function open(picker: Picker, typed = ''): void {
  picker.panel.hidden = false;
  picker.button.setAttribute('aria-expanded', 'true');
  picker.search.value = typed;
  filter(picker, typed);
  const selected = picker.options.find((option) => option.getAttribute('aria-selected') === 'true');
  if (typed === '' && selected !== undefined) setActive(picker, selected);
  picker.search.focus();
  picker.panel.scrollIntoView({ block: 'nearest' });
}

function close(picker: Picker, focusButton: boolean): void {
  picker.panel.hidden = true;
  picker.button.setAttribute('aria-expanded', 'false');
  setActive(picker, undefined);
  if (focusButton) picker.button.focus();
}

/** The button's face: the flag and code, or "Country" and an empty flag outline. */
function showOnButton(button: HTMLButtonElement, option: HTMLElement | undefined): void {
  const flag = button.querySelector<HTMLElement>('[data-country-flag]');
  const code = button.querySelector<HTMLElement>('[data-country-code]');
  const image = option?.querySelector('img')?.cloneNode();
  flag?.replaceChildren(...(image instanceof HTMLImageElement ? [image] : []));
  if (option === undefined) {
    if (code !== null) code.textContent = copy.country;
    button.setAttribute('aria-label', copy.countryNone);
    return;
  }
  const country = callingCodeOf(option);
  if (code !== null) code.textContent = `+${country.code}`;
  button.setAttribute('aria-label', copy.countryPicked(country.name, country.code));
}

/** Shows a country on the button (or none), and marks it in the list. */
function show(picker: Picker, option: HTMLElement | undefined): void {
  picker.value.value = option?.dataset.region ?? '';
  for (const each of picker.options) each.setAttribute('aria-selected', String(each === option));
  showOnButton(picker.button, option);
}

/** Picks a country; tells the form, which keeps its preview and send key in step. */
function choose(picker: Picker, option: HTMLElement): void {
  show(picker, option);
  close(picker, false);
  picker.number.focus();
  picker.value.dispatchEvent(new Event('input', { bubbles: true }));
}

function move(picker: Picker, by: number): void {
  const shown = visible(picker);
  const at = shown.findIndex((option) => option.classList.contains('is-active'));
  setActive(picker, shown[Math.min(Math.max(at + by, 0), shown.length - 1)]);
}

function onSearchKey(picker: Picker, event: KeyboardEvent): void {
  const shown = visible(picker);
  const actions: Readonly<Record<string, () => void>> = {
    ArrowDown: () => {
      move(picker, 1);
    },
    ArrowUp: () => {
      move(picker, -1);
    },
    PageDown: () => {
      move(picker, 8);
    },
    PageUp: () => {
      move(picker, -8);
    },
    Enter: () => {
      const active = shown.find((option) => option.classList.contains('is-active'));
      if (active !== undefined) choose(picker, active);
    },
    Escape: () => {
      close(picker, true);
    },
  };
  const action = actions[event.key];
  if (action === undefined) return;
  event.preventDefault();
  action();
}

/**
 * Arrow keys open the list, and a letter opens it already searching ("g" for Germany). Space and
 * Enter keep their usual click.
 */
function onButtonKey(picker: Picker, event: KeyboardEvent): void {
  if (isOpen(picker)) return;
  const modified = event.ctrlKey || event.metaKey || event.altKey;
  const letter = event.key.length === 1 && event.key !== ' ' && !modified;
  if (!letter && event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
  event.preventDefault();
  open(picker, letter ? event.key : '');
}

/** A number typed or autofilled with its code ("+44 …") picks its country and loses the code. */
function adoptTypedCode(picker: Picker): void {
  const found = countryOfNumber(
    picker.number.value,
    picker.options.map(callingCodeOf),
    picker.value.value,
  );
  if (found === undefined) return;
  show(
    picker,
    picker.root.querySelector<HTMLElement>(`#country-${found.country.region}`) ?? undefined,
  );
  picker.number.value = found.national;
  picker.value.dispatchEvent(new Event('input', { bubbles: true }));
}

function wireClosing(picker: Picker): void {
  document.addEventListener('pointerdown', (event) => {
    if (isOpen(picker) && !(event.target instanceof Node && picker.root.contains(event.target)))
      close(picker, false);
  });
  // Tabbing away closes it; a click inside the list moves focus nowhere, so that stays open.
  picker.root.addEventListener('focusout', (event) => {
    const next = event.relatedTarget;
    if (isOpen(picker) && next instanceof Node && !picker.root.contains(next)) close(picker, false);
  });
  picker.value.form?.addEventListener('reset', () => {
    close(picker, false);
    show(picker, undefined);
  });
}

export function initCountryPicker(root: HTMLElement): void {
  const picker = pickerIn(root);
  if (picker === undefined) return;
  picker.button.addEventListener('click', () => {
    if (isOpen(picker)) close(picker, true);
    else open(picker);
  });
  picker.button.addEventListener('keydown', (event) => {
    onButtonKey(picker, event);
  });
  picker.search.addEventListener('input', () => {
    filter(picker, picker.search.value);
  });
  picker.search.addEventListener('keydown', (event) => {
    onSearchKey(picker, event);
  });
  for (const option of picker.options) {
    // Keeps focus in the search box while pressing, so the list stays open and keyboard-ready.
    option.addEventListener('mousedown', (event) => {
      event.preventDefault();
    });
    option.addEventListener('click', () => {
      choose(picker, option);
    });
  }
  picker.number.addEventListener('change', () => {
    adoptTypedCode(picker);
  });
  wireClosing(picker);
}
