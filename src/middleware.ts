import { defineMiddleware } from 'astro:middleware';
import { methodNotAllowed, safeErrorResponse } from './interface/http/error-responses';
import { isSameOriginRequest, SAFE_METHODS } from './interface/http/origin-check';
import { finaliseResponse } from './interface/http/response-headers';
import { findRoute, isMethodAllowed, type RouteSpec } from './interface/routes/manifest';
import { createContainer, type Container } from './server/container';
import { loadAppEnv, loadPlatform } from './server/runtime';

/**
 * Request pipeline for on-demand routes (AGENTS.md §10.2):
 * correlation ID → container → route manifest (method and origin checks) → handler → headers.
 *
 * Prerendered pages skip all of this: they are static files whose headers come from `_headers`.
 * Auth arrives here with the admin, driven by the same manifest entry.
 */
/**
 * Method and origin checks from the route manifest. Returns a refusal, or undefined to carry on.
 * Origin checks apply to every state-changing request on a route that asks for them (§11.6).
 */
function refusal(
  route: RouteSpec | undefined,
  request: Request,
  container: Container,
): Response | undefined {
  if (route === undefined) return undefined;
  if (!isMethodAllowed(route, request.method)) return methodNotAllowed(route);
  const changesState = !SAFE_METHODS.has(request.method.toUpperCase());
  if (route.csrf === 'origin-check' && changesState && !isSameOriginRequest(request)) {
    container.logger.warn('http.origin_refused', { route: route.pattern });
    return Response.json({ error: 'forbidden' }, { status: 403 });
  }
  return undefined;
}

export const onRequest = defineMiddleware(async (context, next) => {
  if (context.isPrerendered) return next();

  const requestId = crypto.randomUUID();
  const route = findRoute(context.routePattern);
  const kind = route?.kind ?? 'html';

  try {
    const container = createContainer(
      loadAppEnv(),
      {
        requestId,
        waitUntil: (work) => {
          context.locals.cfContext.waitUntil(work);
        },
      },
      loadPlatform(),
    );
    context.locals.requestId = requestId;
    context.locals.container = container;

    const refused = refusal(route, context.request, container);
    return finaliseResponse(refused ?? (await next()), { route, requestId });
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
