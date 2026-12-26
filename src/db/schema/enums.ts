/**
 * PostgreSQL enum catalogue for the financial foundation.
 *
 * Phase 1B.5. All values are LOCKED per the Phase 1B.5 business rules and the
 * Phase 1B.1 architecture. State is deliberately split — booking operational
 * status, payment status, and payout status are SEPARATE enums; there is no
 * single generic "status".
 *
 * Defining every enum here in Phase A means later phases (Booking, Payment,
 * Ledger, …) only add TABLES, never new state vocabularies.
 */
import { pgEnum } from "drizzle-orm/pg-core";

/* ── User / admin ─────────────────────────────────────────────────────── */

export const userRole = pgEnum("user_role", [
  "guest",
  "host",
  "admin",
  "internal", // the Earthy internal entity for owned inventory
]);

export const userStatus = pgEnum("user_status", [
  "active",
  "suspended",
  "deactivated",
]);

/** Individual admin identities (replaces the shared admin password). */
export const adminRole = pgEnum("admin_role", [
  "SUPER_ADMIN",
  "FINANCE_ADMIN",
  "OPERATIONS_ADMIN",
]);

/** Who performed an action (audit + cancellation attribution). */
export const actorKind = pgEnum("actor_kind", [
  "guest",
  "host",
  "admin",
  "system",
]);

/* ── Listings ─────────────────────────────────────────────────────────── */

export const propertyType = pgEnum("property_type", [
  "villa",
  "apartment",
  "hotel",
  "hostel",
]);

export const listingStatus = pgEnum("listing_status", [
  "draft",
  "active",
  "paused",
  "archived",
]);

export const bookingKind = pgEnum("booking_kind", ["property", "experience"]);

/**
 * Phase 1 (admin-created bookings). How a booking's Guest Price was derived —
 * this is NOT a commission model. 'commission' is reserved for a possible
 * future pricing mode and is never set by Phase 1 code paths.
 */
export const pricingEntryMode = pgEnum("pricing_entry_mode", [
  "host_net_plus_markup", // Partner/Other Host: Host Net Rate + Earthy Stays Markup
  "direct_price", // Earthy-managed: admin enters the actual Guest Price directly
  "commission", // reserved, unused in Phase 1
]);

/* ── Cancellation ─────────────────────────────────────────────────────── */

export const cancellationPolicy = pgEnum("cancellation_policy", [
  "flexible",
  "moderate",
  "strict",
]);

/* ── Booking state (three independent axes) ───────────────────────────── */

export const bookingStatus = pgEnum("booking_status", [
  "PENDING_PAYMENT", // dormant gateway-checkout flow only (src/lib/booking/service.ts) — never set by the admin Bookings UI
  "CONFIRMED",
  "CANCELLED",
  "CHECKED_IN",
  "COMPLETED",
  "EXPIRED",
  // Admin Bookings UI (Phase 1, manual/offline aggregator flow) — added
  // alongside the values above rather than renaming them, since the
  // pre-existing gateway flow and its tests assert on PENDING_PAYMENT.
  "TENTATIVE",
  "CHECKED_OUT",
  "NO_SHOW",
]);

export const paymentStatus = pgEnum("payment_status", [
  "UNPAID",
  "PROCESSING",
  "PAID",
  "FAILED",
  "REFUND_PENDING",
  "PARTIALLY_REFUNDED",
  "REFUNDED",
  "PARTIALLY_PAID", // admin Bookings UI: sum(booking_payments) < final_booking_amount_paise
]);

/** Admin Bookings UI — how a lead first reached Earthy Stays. */
export const bookingSource = pgEnum("booking_source", [
  "direct",
  "whatsapp",
  "instagram",
  "phone_call",
  "referral",
  "repeat_guest",
  "airbnb",
  "booking_com",
  "other",
]);

/** Admin Bookings UI — method for a manually recorded booking_payments row. */
export const bookingPaymentMethod = pgEnum("booking_payment_method", [
  "upi",
  "bank_transfer",
  "cash",
  "payment_gateway",
  "other",
]);

export const payoutStatus = pgEnum("payout_status", [
  "NOT_ELIGIBLE",
  "ON_HOLD",
  "ELIGIBLE",
  "PROCESSING",
  "PAID",
  "FAILED",
  "REVERSED",
  "ADJUSTED",
]);

/* ── Payment attempts ─────────────────────────────────────────────────── */

/** Gateway-agnostic attempt state (spec §3). */
export const paymentAttemptStatus = pgEnum("payment_attempt_status", [
  "CREATED",
  "PROCESSING",
  "SUCCEEDED",
  "FAILED",
  "CANCELLED",
]);

/**
 * Kind of payment obligation. V1 collects 100% up front, so only `full` is
 * used; advance/balance are reserved so the enum need not be altered later.
 */
export const paymentKind = pgEnum("payment_kind", ["full", "advance", "balance"]);

/** Payment discrepancy classification (spec §14/§15). */
export const discrepancyType = pgEnum("discrepancy_type", [
  "WRONG_AMOUNT",
  "OVERPAYMENT",
  "UNDERPAYMENT",
  "CURRENCY_MISMATCH",
]);

/* ── Inventory hold (15-minute checkout hold) ─────────────────────────── */

export const inventoryHoldStatus = pgEnum("inventory_hold_status", [
  "active",
  "expired",
  "released",
  "converted", // hold turned into a confirmed booking
]);

/** What kind of inventory a hold/booking targets. */
export const inventoryType = pgEnum("inventory_type", ["property", "experience"]);

/** Financial lifecycle of a booking — distinct from booking/payment/payout. */
export const financialStatus = pgEnum("financial_status", [
  "OPEN",
  "SETTLED",
  "REFUNDING",
  "REFUNDED",
  "DISPUTED",
  "ADJUSTED",
]);

/* ── Host financial onboarding ────────────────────────────────────────── */

export const entityType = pgEnum("entity_type", [
  "individual",
  "sole_proprietor",
  "partnership",
  "llp",
  "private_limited",
  "internal",
]);

export const onboardingStatus = pgEnum("onboarding_status", [
  "not_started",
  "in_progress",
  "submitted",
  "active",
  "suspended",
]);

export const kycStatus = pgEnum("kyc_status", [
  "pending",
  "submitted",
  "under_review",
  "verified",
  "rejected",
  "action_required",
]);

export const bankVerificationStatus = pgEnum("bank_verification_status", [
  "unverified",
  "pending",
  "verified",
  "failed",
]);

/* ── Rules ────────────────────────────────────────────────────────────── */

export const taxCategory = pgEnum("tax_category", [
  "accommodation",
  "experience",
  "service",
  "other",
]);

/** Threshold comparator for a tax rule (per unit per day). */
export const taxComparator = pgEnum("tax_comparator", ["lte", "gt"]);

export const commissionScope = pgEnum("commission_scope", [
  "global",
  "category",
  "host",
  "property",
  "experience",
  "promotional",
  "booking_override",
]);

/* ── Ledger (immutable double-entry) ──────────────────────────────────── */

export const ledgerDirection = pgEnum("ledger_direction", ["debit", "credit"]);

/** Chart of accounts. The exact statutory mapping is reviewed with the CA;
 *  these are internal account references, not a finalized statutory chart. */
export const ledgerAccount = pgEnum("ledger_account", [
  "guest_cash",
  "gateway_clearing",
  "gateway_fee_expense",
  "earthy_commission_revenue",
  "host_payable_liability",
  "host_payout_clearing",
  "refund_payable",
  "gst_payable",
  "adjustment_expense",
  "adjustment_income",
  "dispute_hold",
  "internal_inventory_equity",
]);

export const ledgerEventType = pgEnum("ledger_event_type", [
  "payment_captured",
  "gateway_fee",
  "commission_recognized",
  "gst_recognized",
  "refund_issued",
  "commission_reversed",
  "payout_scheduled",
  "payout_paid",
  "payout_reversed",
  "adjustment_credit",
  "adjustment_debit",
  "dispute_hold",
  "dispute_release",
]);

/* ── Refunds ──────────────────────────────────────────────────────────── */

export const refundType = pgEnum("refund_type", ["full", "partial"]);

export const refundTrigger = pgEnum("refund_trigger", [
  "cancellation",
  "host_cancellation",
  "manual",
  "dispute",
  "overpayment",
]);

export const refundStatus = pgEnum("refund_status", [
  "pending",
  "processing",
  "succeeded",
  "failed",
  "cancelled",
]);

/* ── Adjustments ──────────────────────────────────────────────────────── */

export const adjustmentType = pgEnum("adjustment_type", [
  "host_cancellation_penalty",
  "guest_compensation",
  "goodwill",
  "clawback",
  "correction",
  "overpayment",
  "post_payout_recovery",
]);

export const adjustmentStatus = pgEnum("adjustment_status", [
  "pending",
  "applied",
  "settled",
  "cancelled",
]);

/* ── Disputes ─────────────────────────────────────────────────────────── */

export const disputeSource = pgEnum("dispute_source", [
  "guest_complaint",
  "gateway_chargeback",
  "admin_created",
]);

export const disputeStatus = pgEnum("dispute_status", [
  "open",
  "under_review",
  "awaiting_evidence",
  "resolved",
  "closed",
]);

export const disputeResolution = pgEnum("dispute_resolution", [
  "guest_favor",
  "host_favor",
  "split",
  "withdrawn",
]);

/* ── Query & Marketing Management System (Milestone 1) ───────────────── */

/** Lead pipeline stage. A superset/relabel of the legacy stored_inquiries
 *  status vocabulary — NOT shared with it; see leads.ts module comment. */
export const leadStatus = pgEnum("lead_status", [
  "NEW",
  "IN_PROGRESS",
  "PROPERTY_SHARED",
  "PRICE_SHARED",
  "FOLLOW_UP",
  "BOOKED",
  "LOST",
]);

/** How the lead reached Earthy Stays. Deliberately narrower than
 *  booking_source above (no airbnb/booking_com/repeat_guest) — those are
 *  booking-attribution values, not enquiry-channel values. */
export const leadChannel = pgEnum("lead_channel", [
  "whatsapp",
  "instagram",
  "website",
  "phone_call",
  "other",
]);

/** Which platform a communication_accounts row represents. */
export const communicationAccountKind = pgEnum("communication_account_kind", [
  "whatsapp",
  "instagram",
]);

/**
 * lead_activities row kind — the single unified timeline a lead's "Notes &
 * Activity" view is built from (system events AND the human conversation
 * log interleaved). `note` = internal note (never guest-facing).
 * `incoming_message`/`outgoing_message` = conversation entries staff log
 * manually (Milestone 2, Module Three) — never claims real delivery.
 * `follow_up_logged` = staff noted a follow-up happened; distinct from the
 * structured `lead_follow_ups` task it may relate to.
 */
export const leadActivityType = pgEnum("lead_activity_type", [
  "created",
  "status_changed",
  "assigned",
  "note",
  "incoming_message",
  "outgoing_message",
  "property_shared",
  "price_shared",
  "follow_up_logged",
]);

/* ── AI Reply Assistant + Quick Replies (Milestone 3) ─────────────────── */

/** Mandatory human-approval pipeline for an AI-assisted reply draft — no
 *  draft is ever sent without passing through APPROVED first (spec Module
 *  Five). The AI itself is never called by this app; `promptText`/
 *  `draftText` on ai_drafts are copied to/from Claude manually by staff. */
export const aiDraftStatus = pgEnum("ai_draft_status", [
  "DRAFT",
  "APPROVED",
  "COPIED",
  "SENT_MANUALLY",
  "REJECTED",
]);

/** Which structured prompt template an ai_drafts row was built from. */
export const aiPromptTemplate = pgEnum("ai_prompt_template", [
  "draft_reply",
  "identify_missing_info",
  "handle_price_objection",
  "handle_location_objection",
  "pet_friendly_reply",
  "explain_booking_terms",
  "suggest_next_action",
  "draft_follow_up",
]);

/** saved_replies category (spec Module Six's 13 categories). */
export const quickReplyCategory = pgEnum("quick_reply_category", [
  "greetings",
  "property_sharing",
  "price_sharing",
  "follow_up",
  "booking_confirmation",
  "payment",
  "cancellation",
  "pet_policy",
  "beachfront",
  "minimum_nights",
  "availability",
  "gst",
  "general",
]);

/* ── Marketing Contacts & Broadcast Manager (Milestone 4) ─────────────── */

/** A contact's standing, separate from marketing consent — a suppressed
 *  contact is excluded from every segment regardless of isOptedIn. */
export const contactStatus = pgEnum("contact_status", ["active", "suppressed"]);

/** marketing_consent_events row kind — the append-only audit trail behind
 *  marketing_contacts.isOptedIn/consentAt/optOutAt. */
export const consentEventType = pgEnum("consent_event_type", ["opted_in", "opted_out"]);

/** Campaign lifecycle. PENDING_APPROVAL → APPROVED is spec's "manager
 *  approves" gate — there's no separate manager role (single shared admin
 *  login, see Milestone 0 audit), so this is an explicit second step any
 *  admin takes, not a rubber stamp. Export is only allowed at APPROVED+. */
export const campaignStatus = pgEnum("campaign_status", [
  "DRAFT",
  "PENDING_APPROVAL",
  "APPROVED",
  "COMPLETED",
  "ARCHIVED",
]);

/* ── Review-request automation (Phase 1) ─────────────────────────────── */

/**
 * Lifecycle label for a review_requests row — informational/display only.
 * Per-channel send state (sent-at, attempt counts, errors) lives on the row
 * itself and is what the cron actually gates on, NOT this status; this is
 * set liberally for admin-UI visibility and never blocks a retry.
 */
export const reviewRequestStatus = pgEnum("review_request_status", [
  "active", // created; awaiting guest submission (0 or more channels attempted)
  "reminded", // the 48h reminder has been attempted on at least one channel
  "submitted", // guest left a review — terminal, no further sends
  "revoked", // admin manually revoked the link — terminal
]);
