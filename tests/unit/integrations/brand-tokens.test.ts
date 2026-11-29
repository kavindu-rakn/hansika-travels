import { describe, expect, it } from 'vitest';
import { brand } from '../../../brand.config';
import { renderBrandTokensCss } from '../../../integrations/brand-tokens';

describe('renderBrandTokensCss', () => {
  it('turns the brand palette into kebab-case custom properties', () => {
    const css = renderBrandTokensCss(brand.palette);
    expect(css).toContain('--brand-paper: #F3F4F0;');
    expect(css).toContain('--brand-deep-blue: #123E5F;');
    expect(css.startsWith(':root {')).toBe(true);
  });

  it('refuses anything that is not a #RRGGBB colour, so config cannot inject CSS', () => {
    expect(() =>
      renderBrandTokensCss({ ...brand.palette, fg: '#000; } body { display: none' }),
    ).toThrow(/palette\.fg/);
  });
});
