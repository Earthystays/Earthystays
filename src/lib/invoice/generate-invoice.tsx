/**
 * Generates the one PDF invoice for a booking — idempotent: if
 * bookings.invoice_number is already set, returns the existing
 * number/URL without regenerating anything (so "resend" never creates a
 * second invoice or bumps the sequence). Self-contained: fetches its own
 * booking/guest/property/payments rather than requiring callers to already
 * have them, since it's called from two different places (the status
 * transition to CONFIRMED, and the "Email confirmation" action's fallback).
 */
import { promises as fs } from "node:fs";
import crypto from "node:crypto";
import path from "node:path";
import { eq, sql } from "drizzle-orm";
import { renderToBuffer } from "@react-pdf/renderer";
import type { Database, Tx } from "../../db/client";
import * as schema from "../../db/schema";
import type { TaxSnapshot } from "../finance/tax";
import { nightsBetween } from "../booking/overlap";
import { getLogoDataUri } from "../brand-logo";
import { getCompanyConfig } from "./company-config";
import { InvoicePdfDocument, type InvoicePdfData } from "./invoice-pdf";

const UPLOAD_DIR = path.join(process.cwd(), "public", "uploads", "invoices");

const DATE_LONG = new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric" });
function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value.length <= 10 ? `${value}T12:00:00` : value);
  return Number.isNaN(date.getTime()) ? value : DATE_LONG.format(date);
}

async function writeFileAtomic(filepath: string, data: Buffer): Promise<void> {
  const tmp = `${filepath}.tmp-${crypto.randomBytes(6).toString("hex")}`;
  try {
    await fs.writeFile(tmp, data);
    await fs.rename(tmp, filepath);
  } catch (err) {
    await fs.rm(tmp, { force: true }).catch(() => {});
    throw err;
  }
}

/** "ES/INV/DEC-2026/001" — sequence resets each calendar month, computed as
 *  a simple count-within-month + 1. No dedicated counter table: this is a
 *  single admin manually triggering generation, never high-concurrency, so
 *  the small theoretical race window (two simultaneous generations in the
 *  same month computing the same count) is an acceptable trade for not
 *  adding a new table for it. */
async function nextInvoiceNumber(db: Database | Tx, now: Date): Promise<string> {
  const monthAbbrev = now.toLocaleString("en-US", { month: "short" }).toUpperCase();
  const year = now.getFullYear();
  const prefix = `ES/INV/${monthAbbrev}-${year}/`;
  const [{ count }] = (await db.execute(
    sql`select count(*)::int as count from bookings where invoice_number like ${prefix + "%"}`,
  )) as unknown as Array<{ count: number }>;
  const seq = count + 1;
  return `${prefix}${String(seq).padStart(3, "0")}`;
}

export type GenerateInvoiceResult = { invoiceNumber: string; pdfUrl: string };

export async function generateInvoiceForBooking(
  db: Database,
  bookingId: string,
  now: Date = new Date(),
): Promise<GenerateInvoiceResult> {
  const booking = await db.query.bookings.findFirst({ where: eq(schema.bookings.id, bookingId) });
  if (!booking || booking.kind !== "property") {
    throw new Error(`booking ${bookingId} not found or not a property booking`);
  }

  // Idempotent — never regenerate, never re-number, on repeat calls.
  if (booking.invoiceNumber && booking.invoicePdfUrl) {
    return { invoiceNumber: booking.invoiceNumber, pdfUrl: booking.invoicePdfUrl };
  }

  const [guest, property, paymentRows] = await Promise.all([
    db.query.users.findFirst({ where: eq(schema.users.id, booking.guestId) }),
    booking.propertyId
      ? db.query.properties.findFirst({ where: eq(schema.properties.slug, booking.propertyId) })
      : Promise.resolve(undefined),
    db.query.bookingPayments.findMany({ where: eq(schema.bookingPayments.bookingId, booking.id) }),
  ]);

  const finalAmountPaise = booking.finalBookingAmountPaise ?? booking.guestTotalPaise;
  const paidSoFarPaise = paymentRows.reduce((sum, p) => sum + p.amountPaise, 0);
  const gstRateBps = booking.gstRateBps ?? 0;
  const taxSnapshot = gstRateBps > 0 ? (booking.taxSnapshot as TaxSnapshot) : null;
  const adultsCount = booking.adultsCount ?? booking.guestsCount;
  const childrenCount = booking.childrenCount ?? 0;

  const pdfData: InvoicePdfData = {
    invoiceNumber: "", // filled in below, after the number is reserved
    invoiceDate: formatDate(now.toISOString()),
    bookingNumber: booking.bookingNumber,
    guestName: guest?.fullName ?? "Guest",
    guestEmail: guest?.email ?? null,
    guestPhone: guest?.phone ?? null,
    propertyName: property?.name ?? booking.propertyId ?? "—",
    propertyPlace: property ? [property.city, property.state].filter(Boolean).join(", ") || null : null,
    checkIn: formatDate(booking.checkIn),
    checkOut: formatDate(booking.checkOut),
    nights: booking.checkIn && booking.checkOut ? nightsBetween(booking.checkIn, booking.checkOut) : 0,
    guestsSummary: [
      `${adultsCount} adult${adultsCount === 1 ? "" : "s"}`,
      childrenCount > 0 ? `${childrenCount} child${childrenCount === 1 ? "" : "ren"}` : null,
    ].filter(Boolean).join(", "),
    accommodationAmountRupees: booking.guestPricePaise / 100,
    discountRupees: booking.discountPaise / 100,
    additionalChargesRupees: booking.additionalChargesPaise / 100,
    gstRateBps,
    taxableAmountRupees: taxSnapshot ? taxSnapshot.taxableAmountPaise / 100 : null,
    gstAmountRupees: taxSnapshot ? taxSnapshot.gstPaise / 100 : null,
    finalAmountRupees: finalAmountPaise / 100,
    paidRupees: paidSoFarPaise / 100,
    balanceDueRupees: (finalAmountPaise - paidSoFarPaise) / 100,
    securityDepositRupees: booking.securityDepositPaise / 100,
    logoPngBase64: await getLogoDataUri(300),
  };

  const company = getCompanyConfig();

  const { invoiceNumber, pdfUrl } = await db.transaction(async (tx) => {
    // Re-check inside the transaction in case another call generated one
    // while the queries above were in flight.
    const fresh = await tx.query.bookings.findFirst({
      where: eq(schema.bookings.id, bookingId),
      columns: { invoiceNumber: true, invoicePdfUrl: true },
    });
    if (fresh?.invoiceNumber && fresh.invoicePdfUrl) {
      return { invoiceNumber: fresh.invoiceNumber, pdfUrl: fresh.invoicePdfUrl };
    }

    const invoiceNumber = await nextInvoiceNumber(tx, now);
    const buffer = await renderToBuffer(
      <InvoicePdfDocument data={{ ...pdfData, invoiceNumber }} company={company} />,
    );

    await fs.mkdir(UPLOAD_DIR, { recursive: true });
    const safeNumber = invoiceNumber.replace(/[^a-zA-Z0-9]+/g, "-");
    const filename = `${safeNumber}-${crypto.randomBytes(4).toString("hex")}.pdf`;
    await writeFileAtomic(path.join(UPLOAD_DIR, filename), buffer);
    const pdfUrl = `/uploads/invoices/${filename}`;

    await tx
      .update(schema.bookings)
      .set({ invoiceNumber, invoicePdfUrl: pdfUrl, invoiceGeneratedAt: now, updatedAt: now })
      .where(eq(schema.bookings.id, bookingId));

    return { invoiceNumber, pdfUrl };
  });

  return { invoiceNumber, pdfUrl };
}
