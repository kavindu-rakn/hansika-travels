import { count, eq, gte } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/d1';
import type {
  AddEnquiryOutcome,
  EnquiryRepository,
} from '../../application/ports/enquiry-repository';
import type { Enquiry } from '../../domain/enquiry/enquiry';
import { enquiries } from './schema';

/** The row for a new enquiry. Contact details get columns; the trip is JSON. */
function toRow(enquiry: Enquiry, idempotencyKey: string): typeof enquiries.$inferInsert {
  return {
    id: enquiry.id,
    reference: enquiry.reference,
    idempotencyKey,
    status: enquiry.status,
    name: enquiry.contact.name,
    email: enquiry.contact.email,
    phone: enquiry.contact.phone,
    preferredContact: enquiry.contact.preferredContact,
    trip: enquiry.trip,
    receivedAt: enquiry.receivedAt,
    updatedAt: enquiry.receivedAt,
  };
}

/** Enquiries in D1 through Drizzle's query builder (no string-built SQL, AGENTS.md §11.5). */
export function d1EnquiryRepository(database: D1Database): EnquiryRepository {
  const db = drizzle(database);

  const referenceFor = async (idempotencyKey: string): Promise<string | undefined> => {
    const row = await db
      .select({ reference: enquiries.reference })
      .from(enquiries)
      .where(eq(enquiries.idempotencyKey, idempotencyKey))
      .get();
    return row?.reference;
  };

  return {
    async add(enquiry: Enquiry, idempotencyKey: string): Promise<AddEnquiryOutcome> {
      const earlier = await referenceFor(idempotencyKey);
      if (earlier !== undefined) return { kind: 'duplicate', reference: earlier };
      // A clash on either unique column inserts nothing instead of throwing. Then the idempotency
      // key tells a concurrent double submit apart from an unlucky reference collision.
      const inserted = await db
        .insert(enquiries)
        .values(toRow(enquiry, idempotencyKey))
        .onConflictDoNothing()
        .returning({ id: enquiries.id });
      if (inserted.length > 0) return { kind: 'created' };
      const raced = await referenceFor(idempotencyKey);
      return raced === undefined
        ? { kind: 'reference_taken' }
        : { kind: 'duplicate', reference: raced };
    },

    async countReceivedSince(since: number): Promise<number> {
      const row = await db
        .select({ total: count() })
        .from(enquiries)
        .where(gte(enquiries.receivedAt, since))
        .get();
      return row?.total ?? 0;
    },
  };
}
