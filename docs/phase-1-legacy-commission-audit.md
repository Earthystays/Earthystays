# Phase 1 legacy-commission audit

Question: does anything in the Phase 1 admin-booking path (Host Net Rate +
Earthy Markup, no gateway) still touch the old 15%-commission model? Audited
by grepping every reference to `commission_bps` / `commission_snapshot` /
`commissionBps` / `commissionSnapshot` in `src/`.

## Where commission logic lives (untouched, dormant for Phase 1)

- `src/lib/finance/commission.ts` — the only place the 15% constant
  (`DEFAULT_COMMISSION_BPS`) and the snapshot builder (`buildCommissionSnapshot`)
  are defined.
- `src/lib/booking/quote.ts` — calls `resolveCommissionBps` /
  `buildCommissionSnapshot` when building a guest-facing quote (the pre-Phase-1
  gateway checkout flow).
- `src/lib/booking/service.ts` — `createBooking()` (the gateway/guest-checkout
  path) writes `draft.commissionBps` / `draft.commissionSnapshot` onto the
  `bookings` row it inserts.
- `src/db/schema/bookings.ts` — the `commission_bps` / `commission_snapshot`
  columns themselves. Both are nullable.

## Where Phase 1 (admin-created bookings) stands

`src/lib/booking/admin-service.ts` → `createAdminBooking()` never imports
`commission.ts`, never calls `resolveCommissionBps` / `buildCommissionSnapshot`,
and explicitly leaves both columns null on insert:

```ts
// commissionBps / commissionSnapshot intentionally left null — Phase 1
// never uses a commission model.
```

Pricing for admin-created bookings comes exclusively from
`src/lib/booking/pricing.ts` (`computeBookingPricing`), which is Host Net Rate
+ Earthy Markup or a direct Guest Price — no percentage, no rate resolution,
anywhere in that file.

## Conclusion

The two paths are cleanly separated at the data-flow level, not just by
convention:

- **Gateway/guest-checkout path** (`service.ts` + `quote.ts`) — commission-based,
  pre-existing, left running for a future online-payment phase. Nothing in
  Phase 1 calls into it.
- **Admin-booking path** (`admin-service.ts` + `pricing.ts`) — Host Net Rate +
  Earthy Markup only. `commission_bps` / `commission_snapshot` are always
  `null` on rows this path creates.

No dead/duplicated commission math was found inside the Phase 1 path — the
separation is structural (different modules, different functions), not just a
convention that could silently drift. The only thing worth watching going
forward: any future admin reporting/analytics query that reads
`commission_bps` needs to treat `null` as "not a commission booking" rather
than "0% commission" — those are different facts and a `COALESCE(...,0)` in a
report would misrepresent Phase 1 bookings as commission-priced at 0%.
