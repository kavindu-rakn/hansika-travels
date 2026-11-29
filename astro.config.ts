import cloudflare from '@astrojs/cloudflare';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';
import { brand } from './brand.config';
import { brandTokens } from './integrations/brand-tokens';
import { staticSecurityHeaders } from './integrations/static-security-headers';
import { META_CSP_DIRECTIVES, SCRIPT_SOURCES } from './src/interface/http/csp-policy';

// https://docs.astro.build/en/reference/configuration-reference/
export default defineConfig({
  site: brand.siteUrl,

  // Pages are prerendered by default. A route opts into on-demand rendering with
  // `export const prerender = false`, and must also be declared that way in the route manifest.
  adapter: cloudflare({
    // No images yet. Switch to 'compile' (build-time optimisation) when stock photos land. ADR-0009.
    imageService: 'passthrough',
  }),

  // Better Auth owns sessions, so Astro's KV-backed session store is not needed. ADR-0008.
  session: false,

  security: {
    // Rejects cross-site form posts to on-demand routes (Sec-Fetch-Site, then Origin).
    checkOrigin: true,
    // Astro hashes its own inline scripts and styles into a CSP <meta> tag. The integration below
    // lifts those hashes into a real HTTP header for static pages, and the middleware adds the
    // header-only directives for on-demand pages. See ADR-0006.
    csp: {
      algorithm: 'SHA-256',
      directives: [...META_CSP_DIRECTIVES],
      // Turnstile's script is the only third-party script (the enquiry form's bot check).
      scriptDirective: { resources: [...SCRIPT_SOURCES] },
    },
  },

  // Shiki highlights code with inline styles, which the CSP forbids. The journal has no code blocks.
  markdown: { syntaxHighlight: false },

  integrations: [brandTokens(brand.palette), staticSecurityHeaders()],

  vite: {
    plugins: [tailwindcss()],
  },
});
