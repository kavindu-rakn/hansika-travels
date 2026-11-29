import { AxeBuilder } from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

test.describe('hero slideshow', () => {
  test('changes photo when asked, then stops playing on its own', async ({ page }) => {
    await page.goto('/');
    const photos = page.getByRole('region', { name: 'Photos of Sri Lanka' });
    const toggle = photos.getByRole('button', { name: 'Pause the slideshow' });
    await expect(toggle).toBeVisible();

    await photos.getByRole('button', { name: 'Next photo' }).click();
    await expect(
      photos.getByText('Stilt fishing on the south coast', { exact: true }),
    ).toBeVisible();
    await expect(photos.getByRole('button', { name: 'Play the slideshow' })).toBeVisible();

    await photos.getByRole('button', { name: /Show photo 3 of 3/ }).click();
    await expect(photos.getByText('Sigiriya at first light', { exact: true })).toBeVisible();
    await expect(photos.getByRole('button', { name: /Show photo 3 of 3/ })).toHaveAttribute(
      'aria-current',
      'true',
    );
  });

  test('never plays by itself for people who prefer reduced motion', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await expect(page.getByRole('button', { name: 'Play the slideshow' })).toBeVisible();
  });
});

test.describe('trip planner', () => {
  test('draws a route only when asked, and clears it when the picks change', async ({ page }) => {
    await page.goto('/');
    const planner = page.locator('#plan');
    const draw = planner.getByRole('button', { name: 'Draw my route' });
    await expect(draw).toBeDisabled();

    await planner.getByRole('checkbox', { name: 'Kandy' }).check();
    await expect(planner.getByText('Pick one more place.')).toBeVisible();
    await planner.getByRole('checkbox', { name: 'Ella' }).check();
    await planner.getByRole('checkbox', { name: 'Nuwara Eliya' }).check();
    await expect(draw).toBeEnabled();

    const line = planner.locator('[data-route-line]');
    await expect(line).toHaveAttribute('visibility', 'hidden');
    await draw.click();
    await expect(line).toHaveAttribute('visibility', 'visible');
    const order = planner.getByRole('list', { name: 'A rough order for your trip' });
    // Nuwara Eliya is on the road from Kandy to Ella, so it is visited on the way.
    await expect(order).toHaveText(
      /Airport\s*1\s*Kandy\s*2\s*Nuwara Eliya\s*3\s*Ella\s*Back to the airport/,
    );
    await expect(planner.getByText(/A rough sketch, not a fixed plan/)).toBeVisible();

    await planner.getByRole('checkbox', { name: 'Galle' }).check();
    await expect(line).toHaveAttribute('visibility', 'hidden');
    await expect(order).toBeHidden();
  });

  test('tapping a pin on the map ticks the place in the list', async ({ page }) => {
    await page.goto('/');
    const planner = page.locator('#plan');
    await planner.locator('[data-place="galle"] .dot').click();
    await expect(planner.getByRole('checkbox', { name: 'Galle' })).toBeChecked();
  });

  test('passes axe with a route drawn', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    const planner = page.locator('#plan');
    await planner.getByRole('checkbox', { name: 'Sigiriya' }).check();
    await planner.getByRole('checkbox', { name: 'Galle' }).check();
    await planner.getByRole('button', { name: 'Draw my route' }).click();
    const axe = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
    expect(axe.violations).toEqual([]);
  });
});
