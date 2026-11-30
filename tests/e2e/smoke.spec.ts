import { AxeBuilder } from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

test.describe('public site smoke', () => {
  test('home renders the hero, passes axe and logs no console errors', async ({
    page,
  }, testInfo) => {
    const problems: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') problems.push(message.text());
    });
    page.on('pageerror', (error) => problems.push(error.message));

    const response = await page.goto('/');
    expect(response?.status()).toBe(200);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'Come see the island the way we do.',
    );
    await expect(page.getByRole('complementary', { name: 'About this demo' })).toBeVisible();

    const axe = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
    expect(axe.violations).toEqual([]);
    expect(problems).toEqual([]);

    await page.screenshot({ path: testInfo.outputPath('home.png'), fullPage: true });
  });

  test('the skip link is the first thing a keyboard reaches', async ({ page }) => {
    await page.goto('/');
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
  });

  test('unknown paths get the in-voice 404', async ({ page }) => {
    const response = await page.goto('/this-road-goes-nowhere');
    expect(response?.status()).toBe(404);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'Wrong turn. Happens to the best of us.',
    );
  });
});

test.describe('security headers', () => {
  test('static pages carry the full CSP and the base headers', async ({ request }) => {
    const response = await request.get('/');
    const headers = response.headers();
    const csp = headers['content-security-policy'] ?? '';
    const directive = (name: string) =>
      csp
        .split(';')
        .map((part) => part.trim())
        .find((part) => part.startsWith(`${name} `)) ?? '';
    expect(directive('frame-ancestors')).toBe("frame-ancestors 'none'");
    // Our own scripts by hash, plus Turnstile's host for the enquiry form's bot check.
    expect(directive('script-src')).toMatch(/^script-src 'self' /);
    expect(directive('script-src')).toContain("'sha256-");
    expect(directive('script-src')).toContain('https://challenges.cloudflare.com');
    expect(directive('frame-src')).toBe('frame-src https://challenges.cloudflare.com');
    expect(csp).not.toMatch(/unsafe-(inline|eval)/);
    expect(headers['strict-transport-security']).toContain('max-age=63072000');
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers['x-frame-options']).toBe('DENY');
    expect(headers['cross-origin-opener-policy']).toBe('same-origin');
  });

  test('API responses are locked down, uncached, unindexed and traceable', async ({ request }) => {
    const response = await request.get('/api/health');
    const headers = response.headers();
    expect(await response.json()).toEqual({ status: 'ok' });
    expect(headers['content-security-policy']).toContain("default-src 'none'");
    expect(headers['cache-control']).toBe('no-store');
    expect(headers['x-robots-tag']).toBe('noindex, nofollow');
    expect(headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });

  test('undeclared methods are refused', async ({ request }) => {
    const response = await request.post('/api/health', {
      headers: { Origin: `http://localhost:${process.env.E2E_PORT ?? '4321'}` },
    });
    expect(response.status()).toBe(405);
    expect(response.headers().allow).toBe('GET, HEAD');
  });
});
