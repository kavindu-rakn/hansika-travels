/// <reference types="@astrojs/cloudflare/types.d.ts" />

// Request-scoped values set by src/middleware.ts. Kept as a global script (no top-level import)
// so it merges with Astro's and the Cloudflare adapter's App.Locals.
declare namespace App {
  interface Locals {
    requestId: string;
    // eslint-disable-next-line @typescript-eslint/consistent-type-imports -- a top-level import would turn this global declaration file into a module
    container: import('./server/container').Container;
  }
}

/** CSS custom properties generated from brand.config.ts by integrations/brand-tokens.ts. */
declare module 'virtual:brand-tokens.css';
