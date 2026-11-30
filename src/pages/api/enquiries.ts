import type { APIRoute } from 'astro';
import { handleEnquiryPost } from '../../interface/http/enquiry-endpoint';

export const prerender = false;

/** Public trip enquiries. Method, origin and headers are handled by the middleware (manifest). */
export const POST: APIRoute = ({ request, locals }) =>
  handleEnquiryPost(request, {
    submit: locals.container.submitEnquiry,
    logger: locals.container.logger,
    // Set by Cloudflare's edge. Only ever hashed, never stored as is.
    remoteIp: request.headers.get('CF-Connecting-IP'),
  });
