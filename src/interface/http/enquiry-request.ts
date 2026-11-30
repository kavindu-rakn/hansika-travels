import * as z from 'zod';
import type { SubmitEnquiryCommand } from '../../application/enquiries/submit-enquiry';
import { CONTACT_CHANNELS } from '../../domain/enquiry/enquiry';

/**
 * The shape of `POST /api/enquiries` (AGENTS.md §11.5): strict, every string capped, unknown keys
 * refused. This only checks structure; the domain decides what the values mean.
 */
const short = (max: number) => z.string().max(max);

const dates = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('fixed'), arrive: short(10), leave: short(10) }).strict(),
  z
    .object({
      kind: z.literal('flexible'),
      month: short(7),
      nights: z.number().int().min(0).max(366),
    })
    .strict(),
]);

export const enquiryRequestSchema = z
  .object({
    idempotencyKey: z.uuid(),
    humanToken: z.string().min(1).max(2048),
    /** Honeypot: a field people never see, so only bots fill it in. */
    website: short(200),
    /** Milliseconds between the form appearing and being sent, measured in the browser. */
    fillMs: z.number().int().min(0).max(86_400_000),
    trip: z
      .object({
        places: z.array(short(40)).max(32),
        dates,
        adults: z.number().int().min(0).max(100),
        children: z.number().int().min(0).max(100),
        interests: z.array(short(30)).max(16),
        message: short(2000).nullable(),
      })
      .strict(),
    contact: z
      .object({
        name: short(200),
        email: short(320),
        phone: short(40).nullable(),
        preferredContact: z.enum(CONTACT_CHANNELS),
        consent: z.boolean(),
      })
      .strict(),
  })
  .strict();

export type EnquiryRequest = z.infer<typeof enquiryRequestSchema>;

/** Below this, a "visitor" filled in four steps faster than a person can read them. */
export const MIN_FILL_MS = 3000;

/** True for the cheap bot signals: a filled honeypot, or an impossibly fast form. */
export function looksAutomated(request: EnquiryRequest): boolean {
  return request.website !== '' || request.fillMs < MIN_FILL_MS;
}

export function toCommand(request: EnquiryRequest, remoteIp: string | null): SubmitEnquiryCommand {
  const { trip, contact } = request;
  return {
    idempotencyKey: request.idempotencyKey,
    humanToken: request.humanToken,
    remoteIp,
    draft: {
      name: contact.name,
      email: contact.email,
      phone: contact.phone,
      preferredContact: contact.preferredContact,
      consent: contact.consent,
      places: trip.places,
      dates: trip.dates,
      adults: trip.adults,
      children: trip.children,
      interests: trip.interests,
      message: trip.message,
    },
  };
}
