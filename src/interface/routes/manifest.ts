import type { Role } from '../../domain/access/role';

/**
 * Route manifest (AGENTS.md §11.4): every route the site serves, declared once.
 *
 * Middleware reads it at request time, and tests/security/route-manifest.test.ts fails CI if a page
 * file is missing here, an entry has no page file, or an entry breaks a security invariant
 * (for example a state-changing route without CSRF protection).
 *
 * `pattern` is Astro's route pattern, as exposed by `context.routePattern`.
 */

type HttpMethod = 'GET' | 'HEAD' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

type RouteAccess =
  { readonly kind: 'public' } | { readonly kind: 'session'; readonly roles: readonly Role[] };

/**
 * Rate-limit classes. `public-form` is enforced by the use case's strict D1 counters (per hashed
 * visitor); the others are declared so every route has one and are enforced as they gain writers.
 */
type RateLimitClass = 'none' | 'public-read' | 'public-form' | 'login' | 'admin-write';

/** `origin-check`: Astro's checkOrigin plus our own Origin and Sec-Fetch-Site validation. */
type CsrfMode = 'not-applicable' | 'origin-check';

/** `static`: a prerendered file served by Cloudflare's asset layer (headers from `_headers`). */
export type CachePolicy = 'static' | 'public-edge' | 'no-store';

/** `json` and `binary` responses never render as documents, so they get a CSP that allows nothing. */
export type ResponseKind = 'html' | 'json' | 'binary';

export interface RouteSpec {
  readonly pattern: string;
  readonly description: string;
  /** `page`: a file under src/pages. `framework`: injected by Astro or an integration. */
  readonly source: 'page' | 'framework';
  readonly methods: readonly HttpMethod[];
  readonly render: 'prerender' | 'on-demand';
  readonly access: RouteAccess;
  readonly rateLimit: RateLimitClass;
  readonly csrf: CsrfMode;
  readonly cache: CachePolicy;
  readonly kind: ResponseKind;
  readonly indexable: boolean;
}

const PUBLIC: RouteAccess = { kind: 'public' };

export const ROUTES: readonly RouteSpec[] = [
  {
    pattern: '/',
    description: 'Home: postcard hero and island map',
    source: 'page',
    methods: ['GET'],
    render: 'prerender',
    access: PUBLIC,
    rateLimit: 'none',
    csrf: 'not-applicable',
    cache: 'static',
    kind: 'html',
    indexable: true,
  },
  {
    pattern: '/404',
    description: 'Not found page, in voice',
    source: 'page',
    methods: ['GET'],
    render: 'prerender',
    access: PUBLIC,
    rateLimit: 'none',
    csrf: 'not-applicable',
    cache: 'static',
    kind: 'html',
    indexable: false,
  },
  {
    pattern: '/api/health',
    description: 'Liveness check for the Worker (no data, no dependencies)',
    source: 'page',
    methods: ['GET'],
    render: 'on-demand',
    access: PUBLIC,
    rateLimit: 'public-read',
    csrf: 'not-applicable',
    cache: 'no-store',
    kind: 'json',
    indexable: false,
  },
  {
    pattern: '/api/enquiries',
    description: 'Trip enquiries from the public site (Turnstile, rate limited, idempotent)',
    source: 'page',
    methods: ['POST'],
    render: 'on-demand',
    access: PUBLIC,
    rateLimit: 'public-form',
    csrf: 'origin-check',
    cache: 'no-store',
    kind: 'json',
    indexable: false,
  },
  {
    // Astro's image endpoint. With no remote image domains configured it serves local files only,
    // so it cannot be used to fetch arbitrary URLs (no SSRF).
    pattern: '/_image',
    description: 'Astro image endpoint (framework-injected)',
    source: 'framework',
    methods: ['GET'],
    render: 'on-demand',
    access: PUBLIC,
    rateLimit: 'public-read',
    csrf: 'not-applicable',
    cache: 'public-edge',
    kind: 'binary',
    indexable: false,
  },
];

const BY_PATTERN: ReadonlyMap<string, RouteSpec> = new Map(
  ROUTES.map((route) => [route.pattern, route]),
);

export function findRoute(pattern: string): RouteSpec | undefined {
  return BY_PATTERN.get(pattern);
}

/** HEAD is implied by GET, as in HTTP itself. Anything not declared is refused. */
export function isMethodAllowed(route: RouteSpec, method: string): boolean {
  const upper = method.toUpperCase();
  if (upper === 'HEAD' && route.methods.includes('GET')) return true;
  return route.methods.some((allowed) => allowed === upper);
}

export function allowHeaderValue(route: RouteSpec): string {
  const methods = new Set<string>(route.methods);
  if (methods.has('GET')) methods.add('HEAD');
  return [...methods].join(', ');
}
