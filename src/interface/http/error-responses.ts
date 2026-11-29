import { siteCopy } from '../../ui/content/site-copy';
import { allowHeaderValue, type ResponseKind, type RouteSpec } from '../routes/manifest';

const HTML_ESCAPES: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

/** Escapes text for HTML element content and quoted attributes. */
export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (character) => HTML_ESCAPES[character] ?? character);
}

function renderErrorPage(requestId: string): string {
  const copy = siteCopy.serverError;
  return [
    '<!doctype html>',
    '<html lang="en"><head><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${escapeHtml(copy.title)}</title></head>`,
    `<body><main><h1>${escapeHtml(copy.heading)}</h1>`,
    `<p>${escapeHtml(copy.body)}</p>`,
    `<p><code>${escapeHtml(requestId)}</code></p>`,
    `<p><a href="/">${escapeHtml(copy.backLink)}</a></p>`,
    '</main></body></html>',
  ].join('');
}

/**
 * The one place an unexpected failure becomes a response (AGENTS.md §10.1). It carries the
 * correlation ID and nothing else: no stack trace, no error message, no request data.
 */
export function safeErrorResponse(kind: ResponseKind, requestId: string): Response {
  if (kind !== 'html') {
    return Response.json({ error: 'internal_error', requestId }, { status: 500 });
  }
  return new Response(renderErrorPage(requestId), {
    status: 500,
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  });
}

export function methodNotAllowed(route: RouteSpec): Response {
  return Response.json(
    { error: 'method_not_allowed' },
    { status: 405, headers: { Allow: allowHeaderValue(route) } },
  );
}
