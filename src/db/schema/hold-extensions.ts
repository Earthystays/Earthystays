/**
 * hold_extensions — audit trail for admin-extended inventory holds. Phase 1.
 *
 * Every time an admin extends a PENDING_PAYMENT booking's hold (instead of
 * letting it expire or cancelling it), this records exactly what changed:
 * previous expiry, new expiry, who did it, and when. Append-only — an
 * extension never overwrites or deletes a prior extension row, matching the
 * append-only-history convention already used elsewhere in this schema
 * (bank_accounts, audit-style tables).
 *
 * Not a general-purpose audit_logs table (that's explicitly out of Phase 1
 * scope) — scoped narrowly to the one action Phase 1 needs an audit trail
 * for: hold expiry extension.
 */
import { index, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { createdAt, uuidDefault } from "./_shared";
import { inventoryHolds } from "./inventory-holds";
import { users } from "./users";

export const holdExtensions = pgTable(
  "hold_extensions",
  {
    id: uuid("id").primaryKey().default(uuidDefault),

    inventoryHoldId: uuid("inventory_hold_id")
      .notNull()
      .references(() => inventoryHolds.id),

    previousExpiresAt: timestamp("previous_expires_at", { withTimezone: true }).notNull(),
    newExpiresAt: timestamp("new_expires_at", { withTimezone: true }).notNull(),

    extendedByAdminId: text("extended_by_admin_id")
      .notNull()
      .references(() => users.id),

    /** Same instant as created_at, kept as an explicit named field per the
     *  requirement ("record ... timestamp") — created_at is DB-assigned;
     *  this mirrors it for clarity in reports without relying on the
     *  generic column name. */
    createdAt,
  },
  (t) => [
    index("hold_extensions_hold_idx").on(t.inventoryHoldId),
    index("hold_extensions_admin_idx").on(t.extendedByAdminId),
  ],
);

export type HoldExtensionRow = typeof holdExtensions.$inferSelect;
export type NewHoldExtensionRow = typeof holdExtensions.$inferInsert;
