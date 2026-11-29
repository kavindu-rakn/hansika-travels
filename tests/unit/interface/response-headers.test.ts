import { describe, expect, it } from 'vitest';
import {
  escapeHtml,
  methodNotAllowed,
  safeErrorResponse,
} from '../../../src/interface/http/error-responses';
import {
  cacheControlFor,
  cspFor,
  finaliseResponse,
} from '../../../src/interface/http/response-headers';
import {
  allowHeaderValue,
  findRoute,
  isMethodAllowed,
  type RouteSpec,
} from '../../../src/interface/routes/manifest';

const health = findRoute('/api/health')!;
const home = findRoute('/')!;

describe('finaliseResponse', () => {
  it('applies security headers, the API CSP, no-store, noindex and the request ID to JSON', async () => {
    const response = finaliseResponse(Response.json({ status: 'ok' }), {
      route: health,
      requestId: 'req-1',
    });
    expect(response.headers.get('Content-Security-Policy')).toBe(
      "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
    );
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(response.headers.get('X-Robots-Tag')).toBe('noindex, nofollow');
    expect(response.headers.get('X-Request-Id')).toBe('req-1');
    expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(await response.json()).toEqual({ status: 'ok' });
  });

  it('overrides a weaker Cache-Control or CSP set by a handler: the manifest wins', () => {
    const handler = new Response('x', {
      headers: { 'Cache-Control': 'public, max-age=86400', 'Content-Security-Policy': '*' },
    });
    const response = finaliseResponse(handler, { route: health, requestId: 'req-2' });
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(response.headers.get('Content-Security-Policy')).not.toBe('*');
  });

  it('fails closed for a route missing from the manifest', () => {
    const response = finaliseResponse(new Response('x'), { route: undefined, requestId: 'req-3' });
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(response.headers.get('X-Robots-Tag')).toBe('noindex, nofollow');
    expect(response.headers.get('Content-Security-Policy')).toContain("frame-ancestors 'none'");
  });

  it('leaves indexable pages indexable and keeps the status', () => {
    const response = finaliseResponse(new Response('x', { status: 201 }), {
      route: home,
      requestId: 'req-4',
    });
    expect(response.headers.get('X-Robots-Tag')).toBeNull();
    expect(response.status).toBe(201);
  });
});

describe('cacheControlFor and cspFor', () => {
  it.each([
    ['no-store', 'no-store'],
    ['static', 'public, max-age=0, must-revalidate'],
    ['public-edge', 'public, max-age=60, s-maxage=300, stale-while-revalidate=86400'],
  ] as const)('%s → %s', (policy, header) => {
    expect(cacheControlFor(policy)).toBe(header);
  });

  it('locks down everything that is not an HTML document', () => {
    expect(cspFor('json')).toBe(cspFor('binary'));
    expect(cspFor('json')).toContain("default-src 'none'");
    expect(cspFor('html')).not.toContain("default-src 'none'");
    expect(cspFor(undefined)).toBe(cspFor('html'));
  });
});

describe('method handling', () => {
  it('implies HEAD from GET and refuses anything undeclared', () => {
    expect(isMethodAllowed(health, 'get')).toBe(true);
    expect(isMethodAllowed(health, 'HEAD')).toBe(true);
    expect(isMethodAllowed(health, 'POST')).toBe(false);
    expect(isMethodAllowed(health, 'OPTIONS')).toBe(false);
  });

  it('answers 405 with an Allow header', async () => {
    const response = methodNotAllowed(health);
    expect(response.status).toBe(405);
    expect(response.headers.get('Allow')).toBe('GET, HEAD');
    expect(await response.json()).toEqual({ error: 'method_not_allowed' });
  });

  it('does not add HEAD to a route without GET', () => {
    const postOnly: RouteSpec = { ...health, methods: ['POST'] };
    expect(allowHeaderValue(postOnly)).toBe('POST');
    expect(isMethodAllowed(postOnly, 'HEAD')).toBe(false);
  });
});

describe('safeErrorResponse', () => {
  it('returns only a generic error and the correlation ID for APIs', async () => {
    const response = safeErrorResponse('json', 'req-5');
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: 'internal_error', requestId: 'req-5' });
  });

  it('returns an in-voice HTML page for documents, with the ID escaped', async () => {
    const response = safeErrorResponse('html', '<b>id</b>');
    const body = await response.text();
    expect(response.headers.get('Content-Type')).toBe('text/html; charset=utf-8');
    expect(body).toContain('Our engine coughed.');
    expect(body).toContain('&lt;b&gt;id&lt;/b&gt;');
    expect(body).not.toContain('<b>id</b>');
  });

  it('escapes every HTML-significant character', () => {
    expect(escapeHtml(`<a href="x" title='y'>&</a>`)).toBe(
      '&lt;a href=&quot;x&quot; title=&#39;y&#39;&gt;&amp;&lt;/a&gt;',
    );
  });
});
