/**
 * CSRF defence for state-changing requests (AGENTS.md §11.6), alongside SameSite cookies and
 * Astro's `checkOrigin`: the browser must say the request came from this site.
 *
 * - `Sec-Fetch-Site`, when present, must be `same-origin`.
 * - `Origin` must be present and equal this site's origin. Browsers send it on every POST.
 */
export function isSameOriginRequest(request: Request): boolean {
  const fetchSite = request.headers.get('Sec-Fetch-Site');
  if (fetchSite !== null && fetchSite !== 'same-origin') return false;
  const origin = request.headers.get('Origin');
  return origin !== null && origin === new URL(request.url).origin;
}

/** Methods that only read. Everything else changes state and needs the origin check. */
export const SAFE_METHODS: ReadonlySet<string> = new Set(['GET', 'HEAD', 'OPTIONS']);
