import { index, integer, primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import { ENQUIRY_STATUSES } from '../../domain/enquiry/enquiry-status';
import { CONTACT_CHANNELS, type Enquiry } from '../../domain/enquiry/enquiry';

/**
 * D1 schema (AGENTS.md §5). Migrations are generated from this file with `pnpm db:generate` and
 * committed under `drizzle/`; Wrangler applies them. Timestamps are UTC epoch milliseconds.
 */

/** The trip half of an enquiry, stored as JSON so the shape can grow without a migration. */
export type StoredTrip = Enquiry['trip'];

export const enquiries = sqliteTable(
  'enquiries',
  {
    id: text('id').primaryKey(),
    reference: text('reference').notNull().unique(),
    /** Set by the visitor's browser per submission, so retries and double clicks save once. */
    idempotencyKey: text('idempotency_key').notNull().unique(),
    status: text('status', { enum: ENQUIRY_STATUSES }).notNull(),
    name: text('name').notNull(),
    email: text('email').notNull(),
    phone: text('phone'),
    preferredContact: text('preferred_contact', { enum: CONTACT_CHANNELS }).notNull(),
    trip: text('trip', { mode: 'json' }).$type<StoredTrip>().notNull(),
    receivedAt: integer('received_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  (table) => [
    index('enquiries_received_at').on(table.receivedAt),
    index('enquiries_status').on(table.status),
  ],
);

/**
 * Fixed-window counters for the strict rate limiter. Old windows are not pruned yet; the scheduled
 * clean-up arrives with the retention job (Phase 2, docs/THREAT_MODEL.md §7).
 */
export const rateLimitWindows = sqliteTable(
  'rate_limit_windows',
  {
    key: text('key').notNull(),
    windowStart: integer('window_start').notNull(),
    count: integer('count').notNull(),
  },
  (table) => [primaryKey({ columns: [table.key, table.windowStart] })],
);
