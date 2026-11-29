import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROUTES, type RouteSpec } from '../../src/interface/routes/manifest';

/**
 * AGENTS.md §11.4: every route is declared once, and declarations obey the security invariants.
 * A new page that is not in src/interface/routes/manifest.ts fails CI here.
 */

const PAGES_DIR = join(import.meta.dirname, '..', '..', 'src', 'pages');
const PAGE_FILE = /\.(astro|ts|md|mdx)$/;
const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

interface PageFile {
  readonly pattern: string;
  readonly onDemand: boolean;
}

function toPattern(relativePath: string): string {
  const route = relativePath
    .replaceAll('\\', '/')
    .replace(PAGE_FILE, '')
    .replace(/(^|\/)index$/, '');
  return `/${route}`.replace(/(.)\/$/, '$1');
}

function listPages(): PageFile[] {
  return readdirSync(PAGES_DIR, { recursive: true, encoding: 'utf8' })
    .filter((file) => PAGE_FILE.test(file))
    .map((file) => ({
      pattern: toPattern(file),
      onDemand: /export\s+const\s+prerender\s*=\s*false/.test(
        readFileSync(join(PAGES_DIR, file), 'utf8'),
      ),
    }));
}

const pages = listPages();
const pageRoutes = ROUTES.filter((route) => route.source === 'page');

describe('route manifest coverage', () => {
  it('maps file paths to Astro route patterns', () => {
    expect(toPattern('index.astro')).toBe('/');
    expect(toPattern('tours\\index.astro')).toBe('/tours');
    expect(toPattern('tours/[slug].astro')).toBe('/tours/[slug]');
    expect(toPattern('api/health.ts')).toBe('/api/health');
  });

  it('declares every page file', () => {
    const declared = new Set(pageRoutes.map((route) => route.pattern));
    const missing = pages.filter((page) => !declared.has(page.pattern)).map((page) => page.pattern);
    expect(missing, 'Add these routes to src/interface/routes/manifest.ts').toEqual([]);
  });

  it('has no page entries without a page file', () => {
    const files = new Set(pages.map((page) => page.pattern));
    const stale = pageRoutes
      .filter((route) => !files.has(route.pattern))
      .map((route) => route.pattern);
    expect(stale).toEqual([]);
  });

  it('agrees with each page about prerendering', () => {
    for (const page of pages) {
      const route = pageRoutes.find((candidate) => candidate.pattern === page.pattern);
      expect(route?.render, page.pattern).toBe(page.onDemand ? 'on-demand' : 'prerender');
    }
  });

  it('declares each pattern once', () => {
    expect(new Set(ROUTES.map((route) => route.pattern)).size).toBe(ROUTES.length);
  });
});

describe.each(ROUTES.map((route) => [route.pattern, route] as const))(
  'route %s',
  (_pattern, route: RouteSpec) => {
    const changesState = route.methods.some((method) => UNSAFE_METHODS.has(method));

    it('protects state-changing methods with CSRF checks and a rate limit, on demand only', () => {
      if (!changesState) return;
      expect(route.csrf).toBe('origin-check');
      expect(route.rateLimit).not.toBe('none');
      expect(route.render).toBe('on-demand');
    });

    it('never caches or indexes anything behind a session', () => {
      if (route.access.kind !== 'session') return;
      expect(route.cache).toBe('no-store');
      expect(route.indexable).toBe(false);
      expect(route.render).toBe('on-demand');
      expect(route.access.roles.length).toBeGreaterThan(0);
    });

    it('only prerenders public GET pages, and only prerendered pages are static', () => {
      expect(route.cache === 'static').toBe(route.render === 'prerender');
      if (route.render !== 'prerender') return;
      expect(route.methods).toEqual(['GET']);
      expect(route.access.kind).toBe('public');
    });

    it('keeps APIs, admin and machine responses out of search engines', () => {
      if (
        route.pattern.startsWith('/api') ||
        route.pattern.startsWith('/admin') ||
        route.kind !== 'html'
      ) {
        expect(route.indexable).toBe(false);
      }
    });

    it('only caches publicly what is public', () => {
      if (route.cache === 'public-edge') expect(route.access.kind).toBe('public');
    });
  },
);
