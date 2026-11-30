import { AxeBuilder } from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { MIN_FILL_MS } from '../../src/interface/http/enquiry-request';

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const SITE = `http://localhost:${process.env.E2E_PORT ?? '4321'}`;

/** A month two months ahead, as the month input wants it (YYYY-MM). */
function monthAhead(): string {
  const date = new Date();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + 2);
  return date.toISOString().slice(0, 7);
}

function problemsOn(page: Page): string[] {
  const problems: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(message.text());
  });
  page.on('pageerror', (error) => problems.push(error.message));
  return problems;
}

async function fillToContactStep(page: Page): Promise<void> {
  const form = page.locator('#enquire');
  await form.getByRole('radio', { name: "I'm flexible" }).check();
  await form.getByLabel('Roughly when').fill(monthAhead());
  await form.getByLabel('How many nights').fill('10');
  await form.getByRole('button', { name: 'Next' }).click();
  await form.getByLabel('Adults').fill('2');
  await form.getByRole('checkbox', { name: 'Trains' }).check();
  await form.getByRole('button', { name: 'Next' }).click();
  await expect(form.getByRole('group', { name: /How should we reach you/ })).toBeVisible();
}

async function fillContact(page: Page): Promise<void> {
  const form = page.locator('#enquire');
  await form.getByRole('textbox', { name: 'Your name' }).fill('Test Visitor');
  await form.getByRole('textbox', { name: 'Email' }).fill('visitor@example.com');
  await form.getByRole('checkbox', { name: /You can use these details/ }).check();
}

test.describe('trip enquiry', () => {
  test('goes from map picks to a ticket with a reference', async ({ page }, testInfo) => {
    test.skip(
      testInfo.project.name !== 'phone-360',
      'Sends a real enquiry. Once per run (phone width first) stays inside the per-visitor rate limit.',
    );
    const problems = problemsOn(page);
    await page.goto('/');
    const planner = page.locator('#plan');
    await planner.getByRole('checkbox', { name: 'Kandy' }).check();
    await planner.getByRole('checkbox', { name: 'Ella' }).check();
    await planner.getByRole('button', { name: 'Draw my route' }).click();
    await planner.getByRole('link', { name: 'Next: when are you coming?' }).click();

    const form = page.locator('#enquire');
    await expect(form.getByText('Kandy, Ella', { exact: true })).toBeVisible();
    await fillToContactStep(page);
    await expect(form.getByText(/nothing you send here is saved or read by anyone/)).toBeVisible();
    await fillContact(page);
    // The server refuses forms filled faster than a person could read them. Read like one.
    await page.waitForTimeout(MIN_FILL_MS);
    await form.getByRole('button', { name: 'Send my trip' }).click();

    const done = page.locator('[data-done]');
    await expect(done).toBeVisible({ timeout: 20_000 });
    await expect(done).toBeFocused();
    await expect(done.locator('[data-ticket-reference]')).toHaveText(
      /^HT-[ACDEFGHJKMNPQRTUVWXY34679]{6}$/,
    );
    // DEMO_MODE is on in .dev.vars and CI: the demo keeps nothing and must not promise a reply.
    await expect(done.getByText('Demo ticket')).toBeVisible();
    await expect(
      done.getByText(/nothing was sent or saved and nobody will be in touch/),
    ).toBeVisible();
    await expect(done.getByText("Got it! We'll message you within a day")).toHaveCount(0);
    await expect(done.getByText(/Kandy/)).toBeVisible();

    const axe = await new AxeBuilder({ page }).include('#enquire').withTags(WCAG_TAGS).analyze();
    expect(axe.violations).toEqual([]);
    // Includes CSP violations: Turnstile's script and frame must be allowed by the policy.
    expect(problems).toEqual([]);
    await done.screenshot({ path: testInfo.outputPath('ticket.png') });

    await done.getByRole('button', { name: 'Plan another trip' }).click();
    await expect(form.getByRole('group', { name: /When are you coming/ })).toBeVisible();
  });

  test('the torn ticket stays on screen with the reference on one line', async ({
    page,
  }, testInfo) => {
    // A stubbed reply, so every width can be checked without sending real enquiries. Reduced
    // motion makes the stub tear at once.
    await page.route('**/api/enquiries', (route) =>
      route.fulfill({ status: 201, json: { reference: 'HT-9CNY7M', repeat: false, kept: true } }),
    );
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/#enquire');
    await fillToContactStep(page);
    await fillContact(page);
    await page.locator('#enquire').getByRole('button', { name: 'Send my trip' }).click();

    const ticket = page.locator('[data-ticket].is-torn');
    await expect(ticket).toBeVisible({ timeout: 20_000 });
    // A kept enquiry (the real site) gets the promise of a reply.
    await expect(ticket.getByText("Got it! We'll message you within a day")).toBeVisible();
    const fits = await page.evaluate(() => {
      const stub = document.querySelector<HTMLElement>('[data-ticket] .stub');
      const code = document.querySelector<HTMLElement>('[data-ticket-reference]');
      const actions = document.querySelector<HTMLElement>('.done-actions');
      if (stub === null || code === null || actions === null) {
        return { onScreen: false, oneLine: false, inStub: false, clearOfButtons: false };
      }
      const fontSize = Number.parseFloat(getComputedStyle(code).fontSize);
      const padding = getComputedStyle(stub);
      const room =
        stub.clientWidth -
        Number.parseFloat(padding.paddingLeft) -
        Number.parseFloat(padding.paddingRight);
      return {
        // Bounding boxes include the tear's rotation, which is what matters for "on screen".
        onScreen: stub.getBoundingClientRect().right <= document.documentElement.clientWidth,
        // Layout sizes ignore the rotation, which is what matters for wrapping and fitting.
        oneLine: code.offsetHeight < fontSize * 2,
        inStub: code.offsetWidth <= room,
        // The torn stub must not cover the buttons under it.
        clearOfButtons: stub.getBoundingClientRect().bottom <= actions.getBoundingClientRect().top,
      };
    });
    expect(fits).toEqual({ onScreen: true, oneLine: true, inStub: true, clearOfButtons: true });
    await page.locator('[data-done]').screenshot({
      path: testInfo.outputPath('ticket.png'),
      // The tear moves the stub outside the element's own box; widen the shot to include it.
      style: '[data-done] { padding: 1.5rem; margin: -1.5rem; }',
    });
  });

  test('points at what needs fixing before moving on', async ({ page }) => {
    await page.goto('/#enquire');
    const form = page.locator('#enquire');
    await form.getByRole('button', { name: 'Next' }).click();
    const dates = form.getByLabel('Arriving');
    await expect(form.locator('#err-dates')).toHaveText('Please fill this in.');
    await expect(dates).toHaveAttribute('aria-invalid', 'true');

    await fillToContactStep(page);
    await form.getByRole('textbox', { name: 'Email' }).fill('not-an-email');
    await form.getByRole('radio', { name: 'WhatsApp' }).check();
    await form.getByRole('button', { name: 'Send my trip' }).click();
    await expect(form.locator('#err-name')).toHaveText('Please fill this in.');
    await expect(form.locator('#err-email')).toHaveText("That email doesn't look quite right.");
    await expect(form.locator('#err-preferredContact')).toHaveText(
      'Add a WhatsApp number, or pick email.',
    );
    await expect(form.locator('#err-consent')).toHaveText('We need your OK to use these details.');
    await expect(page.locator('[data-done]')).toBeHidden();
  });

  test('keeps the answers and offers email when sending fails', async ({ page }) => {
    await page.route('**/api/enquiries', (route) =>
      route.fulfill({ status: 503, json: { error: 'unavailable' } }),
    );
    await page.goto('/#enquire');
    await fillToContactStep(page);
    await fillContact(page);
    const form = page.locator('#enquire');
    await form.getByRole('button', { name: 'Send my trip' }).click();

    const status = form.getByRole('alert');
    await expect(status).toContainText("We couldn't send this just now. Nothing's lost", {
      timeout: 20_000,
    });
    const email = status.getByRole('link', { name: /Email us your trip/ });
    await expect(email).toHaveAttribute('href', /^mailto:.+\?subject=Trip%20enquiry&body=/);
    // The email carries the whole trip, not just the places.
    const body = decodeURIComponent((await email.getAttribute('href'))?.split('body=')[1] ?? '');
    expect(body).toMatch(/^Places: .+\nDates: around \d{4}-\d{2}, about 10 nights\nWho: 2 adults/);
    expect(body).toContain('Into: Trains');
    await expect(status).toContainText('On the real site, a WhatsApp button goes here too.');
    await expect(form.getByRole('textbox', { name: 'Your name' })).toHaveValue('Test Visitor');
  });
});

test.describe('form layout', () => {
  test('every field is only as tall as its label, input and hint', async ({ page }) => {
    await page.goto('/#enquire');
    await fillToContactStep(page);
    const stretched = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('#enquire .field')]
        .filter((field) => field.offsetParent !== null)
        .filter((field) => {
          const children = [...field.children].filter(
            (child) => child instanceof HTMLElement && child.offsetParent !== null,
          );
          const content = children.reduce(
            (sum, child) => sum + child.getBoundingClientRect().height,
            0,
          );
          const gaps = Number.parseFloat(getComputedStyle(field).rowGap) * (children.length - 1);
          return field.getBoundingClientRect().height > content + gaps + 2;
        })
        .map((field) => field.textContent.trim().slice(0, 30)),
    );
    expect(stretched).toEqual([]);
  });
});

test.describe('phone number', () => {
  const PHONE = 'WhatsApp or phone (optional)';

  test('picks the country from its list and sends one international number', async ({ page }) => {
    let sent: unknown;
    await page.route('**/api/enquiries', async (route) => {
      sent = route.request().postDataJSON();
      await route.fulfill({
        status: 201,
        json: { reference: 'HT-9CNY7M', repeat: false, kept: true },
      });
    });
    await page.goto('/#enquire');
    await fillToContactStep(page);
    await fillContact(page);
    const form = page.locator('#enquire');
    const country = form.getByRole('button', { name: 'Country code: not picked yet' });
    await country.click();
    await expect(form.getByRole('combobox', { name: 'Find your country' })).toBeFocused();
    await form.getByRole('combobox', { name: 'Find your country' }).fill('sri');
    await expect(form.getByRole('option')).toHaveText([/Sri Lanka\s*\+94/]);
    // The open list passes the same accessibility checks as the rest of the form.
    const scan = await new AxeBuilder({ page }).include('#enquire').withTags(WCAG_TAGS).analyze();
    expect(scan.violations).toEqual([]);
    await form.getByRole('option', { name: /Sri Lanka/ }).click();

    await expect(form.getByRole('button', { name: 'Country code: Sri Lanka, +94' })).toBeVisible();
    await expect(form.getByRole('listbox')).toBeHidden();
    await expect(form.getByRole('textbox', { name: PHONE })).toBeFocused();
    await page.keyboard.type('077 123 4567');
    await expect(form.getByText("We'll use +94 771234567.")).toBeVisible();
    await form.getByRole('button', { name: 'Send my trip' }).click();
    await expect(page.locator('[data-done]')).toBeVisible({ timeout: 20_000 });
    expect(sent).toMatchObject({ contact: { phone: '+94771234567' } });
  });

  test('works from the keyboard alone', async ({ page }) => {
    await page.goto('/#enquire');
    await fillToContactStep(page);
    const form = page.locator('#enquire');
    await form.getByRole('button', { name: /^Country code/ }).focus();
    // A letter opens the list already searching; Enter picks the highlighted country.
    await page.keyboard.type('germ');
    await expect(form.getByRole('combobox', { name: 'Find your country' })).toHaveValue('germ');
    await page.keyboard.press('Enter');
    await expect(form.getByRole('textbox', { name: PHONE })).toBeFocused();
    await expect(form.getByRole('button', { name: 'Country code: Germany, +49' })).toBeVisible();

    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('ArrowDown');
    const search = form.getByRole('combobox', { name: 'Find your country' });
    await expect(search).toHaveAttribute('aria-activedescendant', 'country-DE');
    await page.keyboard.press('ArrowDown');
    await expect(search).not.toHaveAttribute('aria-activedescendant', 'country-DE');
    await page.keyboard.press('Escape');
    await expect(form.getByRole('listbox')).toBeHidden();
    const button = form.getByRole('button', { name: 'Country code: Germany, +49' });
    await expect(button).toBeFocused();
    await expect(button).toHaveAttribute('aria-expanded', 'false');
  });

  test('reads the country from a number typed or autofilled with its code', async ({ page }) => {
    await page.goto('/#enquire');
    await fillToContactStep(page);
    const form = page.locator('#enquire');
    await form.getByRole('textbox', { name: PHONE }).fill('+44 7700 900123');
    await page.keyboard.press('Tab');
    await expect(
      form.getByRole('button', { name: 'Country code: United Kingdom, +44' }),
    ).toBeVisible();
    await expect(form.getByRole('textbox', { name: PHONE })).toHaveValue('7700900123');
    await expect(form.getByText("We'll use +44 7700900123.")).toBeVisible();
  });

  test('asks which country a local number is from', async ({ page }) => {
    await page.goto('/#enquire');
    await fillToContactStep(page);
    await fillContact(page);
    const form = page.locator('#enquire');
    await form.getByRole('textbox', { name: PHONE }).fill('077 123 4567');
    await form.getByRole('button', { name: 'Send my trip' }).click();
    await expect(form.locator('#err-phoneCountry')).toHaveText(
      'Which country is this number from? Pick it next to the number, or start the number with +.',
    );
    const country = form.getByRole('button', { name: 'Country code: not picked yet' });
    await expect(country).toBeFocused();
    await expect(country).toHaveAttribute('aria-invalid', 'true');
    const scan = await new AxeBuilder({ page }).include('#enquire').withTags(WCAG_TAGS).analyze();
    expect(scan.violations).toEqual([]);
  });
});

test.describe('enquiry failures never strand the visitor', () => {
  test('a failed person check still offers email', async ({ page }) => {
    await page.route('**/api/enquiries', (route) =>
      route.fulfill({ status: 403, json: { error: 'human_check_failed' } }),
    );
    await page.goto('/#enquire');
    await fillToContactStep(page);
    await fillContact(page);
    const form = page.locator('#enquire');
    await form.getByRole('button', { name: 'Send my trip' }).click();
    const status = form.getByRole('alert');
    await expect(status).toContainText("The person check didn't go through", { timeout: 20_000 });
    await expect(status.getByRole('link', { name: /Email us your trip/ })).toBeVisible();
  });
});

test.describe('enquiry API', () => {
  const body = { hello: 'world' };

  test('refuses posts that do not come from this site', async ({ request }) => {
    const noOrigin = await request.post('/api/enquiries', { data: body });
    expect(noOrigin.status()).toBe(403);
    const crossSite = await request.post('/api/enquiries', {
      data: body,
      headers: { Origin: 'https://evil.example' },
    });
    expect(crossSite.status()).toBe(403);
  });

  test('refuses anything but JSON, and malformed JSON, without echoing it', async ({ request }) => {
    const form = await request.post('/api/enquiries', {
      headers: { Origin: SITE, 'Content-Type': 'application/x-www-form-urlencoded' },
      data: 'name=%3Cscript%3E',
    });
    expect(form.status()).toBe(415);
    const malformed = await request.post('/api/enquiries', {
      headers: { Origin: SITE },
      data: { ...body, note: '<script>alert(1)</script>' },
    });
    expect(malformed.status()).toBe(400);
    expect(await malformed.text()).not.toContain('<script>');
    expect(malformed.headers()['cache-control']).toBe('no-store');
    expect(malformed.headers()['x-robots-tag']).toBe('noindex, nofollow');
  });

  test('only accepts POST', async ({ request }) => {
    const response = await request.get('/api/enquiries');
    expect(response.status()).toBe(405);
    expect(response.headers().allow).toBe('POST');
  });
});
