/**
 * Deterministic system-admin identity — Phase 1 stopgap.
 *
 * `bookings.created_by_admin_id` and `hold_extensions.extended_by_admin_id`
 * are both `text` foreign keys into `users.id` (see src/db/schema/bookings.ts,
 * src/db/schema/hold-extensions.ts). But the CURRENT admin auth implementation
 * (src/lib/admin-session.ts + src/lib/admin-auth.ts) is a single shared
 * password with anonymous, per-login session ids (`AdminSession.sid`) —
 * there is no per-admin user row anywhere in the live auth system today.
 * `src/db/schema/enums.ts` even names this explicitly: `adminRole` is
 * commented "Individual admin identities (replaces the shared admin
 * password)", and `src/db/schema/index.ts`'s phase map lists `admin_users`
 * as a future Phase L table that does not exist yet.
 *
 * Until that per-admin-identity work lands, every admin-attributed booking
 * action (created / payment confirmed / cancelled / hold extended) is
 * recorded against this ONE deterministic row — so the audit trail can say
 * "an admin did this, and when" but not "which admin". Same rationale and
 * shape as INTERNAL_EARTHY_USER_ID (./internal-entity.ts) for owned-inventory
 * hosts: a single deterministic id so the existing FK-based architecture
 * works today without waiting on a not-yet-built identity system.
 *
 * REQUIRES A ONE-TIME SEED — this id is not created automatically by any
 * migration or app code path. Before any admin booking action can succeed,
 * insert the row it references:
 *
 *   insert into users (id, email, full_name, role, is_admin, status)
 *   values ('usr_admin_system', 'admin@earthystays.internal', 'Earthy Admin',
 *           'admin', true, 'active')
 *   on conflict (id) do nothing;
 *
 * When real per-admin identity (Phase L `admin_users`, or admin accounts
 * inside `users`) ships, replace every reference to this constant with the
 * actual acting admin's id and delete this file.
 */
export const ADMIN_SYSTEM_USER_ID = "usr_admin_system";
