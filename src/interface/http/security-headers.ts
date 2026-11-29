/** A response header as a name/value pair. */
export type HeaderPair = readonly [name: string, value: string];

/**
 * Headers sent on every response, static or on demand (AGENTS.md §11.6). CSP and Cache-Control are
 * not here because they depend on the kind of response; see csp-policy.ts and response-headers.ts.
 */
export const BASE_SECURITY_HEADERS: readonly HeaderPair[] = [
  // Two years. `preload` is added only once the production domain is stable (ADR-0014).
  ['Strict-Transport-Security', 'max-age=63072000; includeSubDomains'],
  ['X-Content-Type-Options', 'nosniff'],
  ['Referrer-Policy', 'strict-origin-when-cross-origin'],
  [
    'Permissions-Policy',
    'accelerometer=(), browsing-topics=(), camera=(), display-capture=(), geolocation=(), gyroscope=(), ' +
      'hid=(), magnetometer=(), microphone=(), midi=(), payment=(), serial=(), usb=()',
  ],
  ['Cross-Origin-Opener-Policy', 'same-origin'],
  ['Cross-Origin-Resource-Policy', 'same-origin'],
  // Legacy backup for frame-ancestors.
  ['X-Frame-Options', 'DENY'],
];
