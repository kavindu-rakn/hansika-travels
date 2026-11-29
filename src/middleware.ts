import { defineMiddleware } from 'astro:middleware';
import { methodNotAllowed, safeErrorResponse } from './interface/http/error-responses';
import { finaliseResponse } from './interface/http/response-headers';
import { findRoute, isMethodAllowed } from './interface/routes/manifest';
import { createContainer } from './server/container';
import { loadAppEnv } from './server/runtime';

/**
 * Request pipeline for on-demand routes (AGENTS.md §10.2):
 * correlation ID → container → route manifest (method check) → handler → headers.
 *
 * Prerendered pages skip all of this: they are static files whose headers come from `_headers`.
 * Later slices add auth, rate limiting and origin checks here, driven by the same manifest entry.
 */
export const onRequest = defineMiddleware(async (context, next) => {
  if (context.isPrerendered) return next();

  const requestId = crypto.randomUUID();
  const route = findRoute(context.routePattern);
  const kind = route?.kind ?? 'html';

  try {
    const container = createContainer(loadAppEnv(), {
      requestId,
      waitUntil: (work) => {
        context.locals.cfContext.waitUntil(work);
      },
    });
    context.locals.requestId = requestId;
    context.locals.container = container;

    if (route !== undefined && !isMethodAllowed(route, context.request.method)) {
      return finaliseResponse(methodNotAllowed(route), { route, requestId });
    }
    return finaliseResponse(await next(), { route, requestId });
  } catch (error: unknown) {
    // The container may not exist (for example invalid configuration), so log directly.
    console.error(
      JSON.stringify({
        level: 'error',
        event: 'http.request.failed',
        requestId,
        route: context.routePattern,
        errorName: error instanceof Error ? error.name : 'unknown',
      }),
    );
    return finaliseResponse(safeErrorResponse(kind, requestId), { route, requestId });
  }
});
