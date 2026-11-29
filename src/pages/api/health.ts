import type { APIRoute } from 'astro';

export const prerender = false;

/**
 * Liveness check: proves the Worker answers and the middleware applied its headers.
 * Deliberately touches no bindings and returns no version or environment details.
 */
export const GET: APIRoute = () => Response.json({ status: 'ok' });
