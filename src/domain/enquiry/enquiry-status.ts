import { domainError, type DomainError } from '../shared/domain-error';
import { err, ok, type Result } from '../shared/result';

/**
 * Enquiry lifecycle (AGENTS.md §5): new → seen → replied → closed → archived.
 *
 * The transition table is the single source of truth (State pattern, AGENTS.md §10.3). Archiving is
 * a soft delete, so an archived enquiry can be restored to the status it had before; the use case
 * remembers which one.
 */
export const ENQUIRY_STATUSES = ['new', 'seen', 'replied', 'closed', 'archived'] as const;

export type EnquiryStatus = (typeof ENQUIRY_STATUSES)[number];

const TRANSITIONS: Readonly<Record<EnquiryStatus, readonly EnquiryStatus[]>> = {
  // The owner may reply straight from the inbox without opening the enquiry first.
  new: ['seen', 'replied', 'archived'],
  seen: ['replied', 'closed', 'archived'],
  replied: ['closed', 'archived'],
  closed: ['archived'],
  // Restore (undo archive) returns to the previous status.
  archived: ['new', 'seen', 'replied', 'closed'],
};

export type EnquiryTransitionError = DomainError<'enquiry.illegal_transition'>;

export function allowedNextStatuses(from: EnquiryStatus): readonly EnquiryStatus[] {
  return TRANSITIONS[from];
}

export function canTransition(from: EnquiryStatus, to: EnquiryStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

export function transitionEnquiryStatus(
  from: EnquiryStatus,
  to: EnquiryStatus,
): Result<EnquiryStatus, EnquiryTransitionError> {
  if (!canTransition(from, to)) {
    return err(
      domainError(
        'enquiry.illegal_transition',
        `An enquiry cannot move from "${from}" to "${to}".`,
      ),
    );
  }
  return ok(to);
}
