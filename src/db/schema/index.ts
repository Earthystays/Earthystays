/**
 * Schema barrel for the financial foundation.
 *
 * Phase 1B.5 — Phase A establishes shared primitives, the full enum catalogue,
 * and the root `users` table. Later phases add tables here:
 *   B: properties, experiences, stored_inquiries
 *   C: bookings, inventory_holds
 *   D: payments, payment_attempts
 *   E: tax_rules, commission_rules
 *   F: booking_financials
 *   G: ledger_journals, ledger_entries
 *   H: refunds   I: payouts   J: adjustments   K: disputes
 *   L: admin_users, audit_logs
 *   Phase 1 (admin booking creation, separate from the Phase A-L design doc):
 *     properties.is_bookable, users.phone_normalized, bookings pricing/audit
 *     columns, hold_extensions — see src/lib/booking/{eligibility,pricing,
 *     guest-matching,admin-service}.ts
 *
 * `drizzle.config.ts` points at this file, so exporting a table here is what
 * puts it into the generated migrations.
 */
export * from "./enums";
export * from "./users";

// Phase B — core model + host financial onboarding.
export * from "./properties";
export * from "./experiences";
export * from "./stored-inquiries";
export * from "./payment-account";
export * from "./kyc";
export * from "./bank-account";

// Phase C — real booking + inventory hold.
export * from "./bookings";
export * from "./inventory-holds";

// Phase D — payment obligation + attempts + webhook idempotency.
export * from "./payments";

// Phase 1 — admin booking creation audit trail.
export * from "./hold-extensions";

// Admin Bookings UI — manual/offline payment receipts (separate from the
// gateway-oriented `payments` table above).
export * from "./booking-payments";

// Guest Review Automation (Phase 1) — post-checkout review-request tracking.
export * from "./review-requests";

// Phase 2 — Query & Marketing Management System (Milestone 1).
export * from "./staff";
export * from "./communication-accounts";
export * from "./leads";
export * from "./lead-activities";

// Milestone 2 — Enquiry Details & Staff Workflow (follow-up tracking).
export * from "./lead-follow-ups";

// Milestone 3 — Property Matching & AI Assistance.
export * from "./ai-drafts";
export * from "./saved-replies";

// Milestone 4 — Marketing Contacts & Broadcast Manager.
export * from "./marketing-contacts";
export * from "./marketing-consent-events";
export * from "./campaigns";
export * from "./campaign-recipients";

// WhatsApp Integration pilot — inbound webhook audit trail.
export * from "./whatsapp-webhook-events";

// Re-export the money/rate helpers so callers can `import { money } from "@/db/schema"`.
export * from "./_shared";
