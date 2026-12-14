import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import * as schema from "@/db/schema";
import { listBookableProperties } from "@/lib/booking/eligibility";
import { createAdminBookingAction } from "../actions";
import { CreateBookingForm } from "./create-booking-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "New Booking · Admin · Earthy Stays" };

type SearchParams = Promise<{ error?: string; propertySlug?: string; inquiryId?: string }>;

export default async function NewBookingPage({ searchParams }: { searchParams: SearchParams }) {
  const sp = await searchParams;
  const db = getDb();

  const [properties, guestRows] = await Promise.all([
    listBookableProperties(db),
    db.query.users.findMany({
      where: eq(schema.users.role, "guest"),
      orderBy: [desc(schema.users.createdAt)],
      limit: 50,
    }),
  ]);

  const recentGuests = guestRows.map((g) => ({
    id: g.id,
    fullName: g.fullName,
    phone: g.phone ?? "",
    email: g.email,
  }));

  return (
    <div className="mx-auto max-w-4xl">
      <header className="mb-6">
        <p className="admin-eyebrow">Bookings</p>
        <h1 className="admin-page-title">New Booking</h1>
        <p className="admin-subtitle mt-1">
          Record a booking finalised over WhatsApp, phone, Instagram, or another offline channel. It&apos;s created
          Confirmed right away — blocking these dates on the calendar and emailing the guest immediately.
        </p>
      </header>

      <CreateBookingForm
        properties={properties.map((p) => ({
          slug: p.slug,
          name: p.name,
          city: p.city,
          state: p.state,
          code: p.code,
          internalName: p.internalName,
        }))}
        recentGuests={recentGuests}
        action={createAdminBookingAction}
        defaultValues={{ propertySlug: sp.propertySlug, inquiryId: sp.inquiryId }}
        errorMessage={sp.error ?? null}
      />
    </div>
  );
}
