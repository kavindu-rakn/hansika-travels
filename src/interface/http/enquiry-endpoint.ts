import type {
  EnquiryReceived,
  SubmitEnquiryCommand,
  SubmitEnquiryError,
} from '../../application/enquiries/submit-enquiry';
import type { Logger } from '../../application/ports/logger';
import { assertNever } from '../../domain/shared/assert-never';
import type { Result } from '../../domain/shared/result';
import { enquiryRequestSchema, looksAutomated, toCommand } from './enquiry-request';

/** Enquiries are a few hundred bytes; anything near this is not a person filling in a form. */
export const MAX_ENQUIRY_BYTES = 16_384;

export interface EnquiryEndpointDeps {
  readonly submit: (
    command: SubmitEnquiryCommand,
  ) => Promise<Result<EnquiryReceived, SubmitEnquiryError>>;
  readonly logger: Logger;
  readonly remoteIp: string | null;
}

const json = (status: number, body: unknown, headers: Record<string, string> = {}): Response =>
  Response.json(body, { status, headers });

/** Reads at most `limit` bytes of the body, or undefined if there is more. */
async function readLimited(request: Request, limit: number): Promise<string | undefined> {
  const declared = Number(request.headers.get('Content-Length') ?? '0');
  if (declared > limit || request.body === null) return declared > limit ? undefined : '';
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (let part = await reader.read(); !part.done; part = await reader.read()) {
    size += part.value.byteLength;
    if (size > limit) {
      await reader.cancel();
      return undefined;
    }
    chunks.push(part.value);
  }
  const bytes = new Uint8Array(size);
  chunks.reduce((offset, chunk) => (bytes.set(chunk, offset), offset + chunk.byteLength), 0);
  return new TextDecoder().decode(bytes);
}

function parseBody(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/** Maps the use case's outcome to a response. Messages are codes; the page words them (§8). */
export function toResponse(result: Result<EnquiryReceived, SubmitEnquiryError>): Response {
  if (result.ok) {
    const { reference, repeat, kept } = result.value;
    return json(repeat ? 200 : 201, { reference, repeat, kept });
  }
  const error = result.error;
  switch (error.code) {
    case 'enquiry.invalid':
      return json(400, { error: 'invalid', issues: error.issues });
    case 'enquiry.rate_limited':
      return json(
        429,
        { error: 'rate_limited' },
        { 'Retry-After': String(error.retryAfterSeconds) },
      );
    case 'enquiry.human_check_failed':
      return json(403, { error: 'human_check_failed' });
    case 'enquiry.human_check_unavailable':
    case 'enquiry.paused':
    case 'enquiry.disabled':
      return json(503, { error: 'unavailable' }, { 'Retry-After': '300' });
    default:
      return assertNever(error, 'enquiry error');
  }
}

/**
 * `POST /api/enquiries`: parse, screen out obvious bots, run the use case, map the result
 * (AGENTS.md §10.2). The route manifest and middleware have already checked the method and origin.
 */
export async function handleEnquiryPost(
  request: Request,
  deps: EnquiryEndpointDeps,
): Promise<Response> {
  const type = request.headers.get('Content-Type') ?? '';
  if (!/^application\/json\s*(;|$)/i.test(type))
    return json(415, { error: 'unsupported_media_type' });
  const text = await readLimited(request, MAX_ENQUIRY_BYTES);
  if (text === undefined) return json(413, { error: 'too_large' });
  const parsed = enquiryRequestSchema.safeParse(parseBody(text));
  if (!parsed.success) return json(400, { error: 'invalid_request' });
  if (looksAutomated(parsed.data)) {
    deps.logger.warn('enquiry.bot_signal', { honeypot: parsed.data.website !== '' });
    return json(400, { error: 'invalid_request' });
  }
  return toResponse(await deps.submit(toCommand(parsed.data, deps.remoteIp)));
}
