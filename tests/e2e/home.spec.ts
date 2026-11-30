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
    // The hills make a loop (the A4 one way, Kandy the other), with Nuwara Eliya on the way
    // between Ella and Kandy. It runs the way that ends nearest the airport, so Kandy is last.
    await expect(order).toHaveText(
      /Airport\s*1\s*Ella\s*2\s*Nuwara Eliya\s*3\s*Kandy\s*Back to the airport/,
    );
    await expect(planner.getByText(/A rough sketch, not a fixed plan/)).toBeVisible();

    await planner.getByRole('checkbox', { name: 'Galle' }).check();
    await expect(line).toHaveAttribute('visibility', 'hidden');
    await expect(order).toBeHidden();
  });

  test('Select all ticks every place and Clear all unticks them, keeping focus', async ({
    page,
  }) => {
    await page.goto('/');
    const planner = page.locator('#plan');
    const boxes = planner.getByRole('checkbox');
    const total = await boxes.count();
    const selectAll = planner.getByRole('button', { name: 'Select all' });
    await selectAll.click();
    await expect(planner.getByRole('checkbox', { checked: true })).toHaveCount(total);
    await expect(planner.getByText(`${String(total)} places picked.`)).toBeVisible();
    await expect(selectAll).toBeFocused();

    await planner.getByRole('button', { name: 'Clear all' }).click();
    await expect(planner.getByRole('checkbox', { checked: true })).toHaveCount(0);
    await expect(planner.getByText('Pick at least two places.')).toBeVisible();
  });

  test('every place at once makes one loop that ends near the airport', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    const planner = page.locator('#plan');
    await planner.getByRole('button', { name: 'Select all' }).click();
    await planner.getByRole('button', { name: 'Draw my route' }).click();
    const order = planner.getByRole('list', { name: 'A rough order for your trip' });
    // North first, then east, the hills and the south coast, finishing at Colombo by the airport.
    await expect(order).toHaveText(/^Airport\s*1\s*Anuradhapura\s*2\s*Jaffna/);
    await expect(order).toHaveText(/Galle\s*13\s*Colombo\s*Back to the airport$/);
  });

  test('place names on the map never overlap each other or another pin', async ({ page }) => {
    await page.goto('/');
    const clashes = await page.evaluate(() => {
      const boxOf = (element: SVGGraphicsElement | null) => {
        const box = element?.getBBox();
        const at = element?.getCTM() ?? undefined;
        if (box === undefined || at === undefined) return { left: 0, right: 0, top: 0, bottom: 0 };
        return {
          left: box.x + at.e,
          right: box.x + box.width + at.e,
          top: box.y + at.f,
          bottom: box.y + box.height + at.f,
        };
      };
      const pins = [...document.querySelectorAll<SVGGElement>('#plan [data-place]')].map((pin) => ({
        id: pin.dataset.place ?? '',
        label: boxOf(pin.querySelector<SVGGraphicsElement>('.label')),
        dot: boxOf(pin.querySelector<SVGGraphicsElement>('.dot')),
      }));
      type Box = (typeof pins)[number]['label'];
      const overlap = (a: Box, b: Box) =>
        a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
      return pins.flatMap((pin) =>
        pins
          .filter((other) => other.id !== pin.id)
          .filter((other) => overlap(pin.label, other.label) || overlap(pin.label, other.dot))
          .map((other) => `${pin.id} / ${other.id}`),
      );
    });
    expect(clashes).toEqual([]);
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
