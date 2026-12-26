/**
 * Typed errors for the Query & Marketing Management System (Milestone 1).
 * Mirrors src/lib/booking/errors.ts.
 */
export type QueryErrorCode =
  | "LEAD_NOT_FOUND"
  | "FOLLOW_UP_NOT_FOUND"
  | "DRAFT_NOT_FOUND"
  | "REPLY_NOT_FOUND"
  | "CONTACT_NOT_FOUND"
  | "CAMPAIGN_NOT_FOUND"
  | "INVALID_INPUT";

export class QueryError extends Error {
  constructor(
    public readonly code: QueryErrorCode,
    message?: string,
  ) {
    super(message ?? code);
    this.name = "QueryError";
  }
}
