import type { AstroIntegration } from 'astro';

/** Colour name to #RRGGBB value, as in `brand.palette`. */
type Palette = Readonly<Record<string, string>>;

const VIRTUAL_ID = 'virtual:brand-tokens.css';
const RESOLVED_ID = `\0${VIRTUAL_ID}`;
const HEX_COLOUR = /^#[0-9a-f]{6}$/i;

function toKebabCase(key: string): string {
  return key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
}

/**
 * Renders the palette as `--brand-*` custom properties. Values are validated so a typo in the
 * config fails the build instead of producing broken (or injected) CSS.
 */
export function renderBrandTokensCss(palette: Palette): string {
  const lines = Object.entries(palette).map(([key, value]) => {
    if (!HEX_COLOUR.test(value)) {
      throw new Error(`brand.config.ts palette.${key} must be a #RRGGBB colour, got "${value}".`);
    }
    return `  --brand-${toKebabCase(key)}: ${value};`;
  });
  return `:root {\n${lines.join('\n')}\n}\n`;
}

/**
 * Exposes brand.config.ts colours as a real stylesheet (`import 'virtual:brand-tokens.css'`).
 * A bundled stylesheet needs no inline <style>, so the CSP stays hash-only (ADR-0012).
 */
export function brandTokens(palette: Palette): AstroIntegration {
  const css = renderBrandTokensCss(palette);
  return {
    name: 'hansika:brand-tokens',
    hooks: {
      'astro:config:setup': ({ updateConfig }) => {
        updateConfig({
          vite: {
            plugins: [
              {
                name: 'hansika:brand-tokens',
                resolveId: (id: string) => (id === VIRTUAL_ID ? RESOLVED_ID : undefined),
                load: (id: string) => (id === RESOLVED_ID ? css : undefined),
              },
            ],
          },
        });
      },
    },
  };
}
