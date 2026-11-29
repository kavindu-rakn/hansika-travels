import type { CachePolicy, ResponseKind, RouteSpec } from '../routes/manifest';
import { directivesToHeader } from './csp';
import { API_CSP_DIRECTIVES, ON_DEMAND_HTML_CSP_DIRECTIVES } from './csp-policy';
import { BASE_SECURITY_HEADERS } from './security-headers';

export interface ResponseContext {
  /** `undefined` when the request matched no declared route: treated as private and unindexed. */
  readonly route: RouteSpec | undefined;
  readonly requestId: string;
}

export function cacheControlFor(policy: CachePolicy): string {
  switch (policy) {
    case 'no-store':
      return 'no-store';
    case 'public-edge':
      // Browsers revalidate quickly; the edge keeps a copy and serves it stale if D1 is struggling.
      return 'public, max-age=60, s-maxage=300, stale-while-revalidate=86400';
    case 'static':
      return 'public, max-age=0, must-revalidate';
  }
}

const API_CSP = directivesToHeader(API_CSP_DIRECTIVES);
const ON_DEMAND_HTML_CSP = directivesToHeader(ON_DEMAND_HTML_CSP_DIRECTIVES);

/** Unknown routes are treated as HTML: the meta tag Astro adds still covers fetch directives. */
export function cspFor(kind: ResponseKind | undefined): string {
  return kind === 'json' || kind === 'binary' ? API_CSP : ON_DEMAND_HTML_CSP;
}

/**
 * Applies the security, caching and indexing headers to an on-demand response. The manifest is
 * the single source: a handler cannot weaken Cache-Control or the CSP by setting its own.
 * Unknown routes fail closed (no-store, noindex).
 */
export function finaliseResponse(response: Response, context: ResponseContext): Response {
  const { route, requestId } = context;
  const headers = new Headers(response.headers);

  for (const [name, value] of BASE_SECURITY_HEADERS) headers.set(name, value);
  headers.set('Content-Security-Policy', cspFor(route?.kind));
  headers.set('Cache-Control', cacheControlFor(route?.cache ?? 'no-store'));
  if (route?.indexable !== true) headers.set('X-Robots-Tag', 'noindex, nofollow');
  headers.set('X-Request-Id', requestId);

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
