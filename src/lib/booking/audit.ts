/**
 * Lightweight audit-event sink for the booking lifecycle. Phase 1B.5 Phase C.
 *
 * The full immutable AuditLog TABLE arrives in Phase L. This injectable sink
 * lets the booking service emit structured audit events now (booking created /
 * confirmed / cancelled, hold created / expired / released / converted) without
 * prematurely building that table. Tests inject a capturing sink; the default
 * logs to the console.
 */
export type BookingAuditAction =
  | "booking.created"
  | "booking.confirmed"
  | "booking.cancelled"
  | "booking.expired"
  | "hold.created"
  | "hold.expired"
  | "hold.released"
  | "hold.converted"
  | "hold.extended" // Phase 1 — admin extended a PENDING_PAYMENT booking's hold
  // Phase D — payment lifecycle
  | "payment.created"
  | "payment.attempt.created"
  | "payment.attempt.failed"
  | "payment.attempt.succeeded"
  | "payment.verified"
  | "payment.discrepancy"
  | "payment.recorded.manual" // Phase 1 — admin manually marked a payment PAID (no gateway)
  // Admin Bookings UI — status/payment/notes management
  | "booking.status_changed"
  | "booking.payment_recorded"
  | "booking.notes_updated";

export type AuditEvent = {
  action: BookingAuditAction;
  entity: "booking" | "inventory_hold" | "payment" | "payment_attempt";
  entityId: string;
  actorKind: "guest" | "host" | "admin" | "system";
  actorId?: string | null;
  reason?: string;
  metadata?: Record<string, unknown>;
  at: string; // ISO
};

export interface AuditSink {
  emit(event: AuditEvent): void | Promise<void>;
}

export const consoleAuditSink: AuditSink = {
  emit(event) {
    // eslint-disable-next-line no-console
    console.log(`[audit] ${event.action} ${event.entity}:${event.entityId}`, event.metadata ?? "");
  },
};

/** Captures events in memory — for tests. */
export class MemoryAuditSink implements AuditSink {
  events: AuditEvent[] = [];
  emit(event: AuditEvent) {
    this.events.push(event);
  }
  actions() {
    return this.events.map((e) => e.action);
  }
}
