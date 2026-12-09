"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { PropertyForm } from "../property-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { AvailabilityProperty, AvailabilityPropertyInput } from "@/lib/data/availability-desk";

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}
function addDays(dateStr: string, days: number) {
  const d = new Date(dateStr + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export default function ManageAvailabilityPropertyPage() {
  const params = useParams();
  const id = params.id as string;
  const [property, setProperty] = useState<AvailabilityProperty | null>(null);

  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [available, setAvailable] = useState(true);
  const [price, setPrice] = useState(8000);
  const [savingAvail, setSavingAvail] = useState(false);
  const [availMessage, setAvailMessage] = useState("");

  useEffect(() => {
    const today = todayStr();
    setStartDate(today);
    setEndDate(addDays(today, 6));
  }, []);

  useEffect(() => {
    fetch(`/api/admin/availability/properties/${id}`)
      .then((r) => r.json())
      .then((data) => setProperty(data.property));
  }, [id]);

  async function handleSubmit(data: AvailabilityPropertyInput) {
    const res = await fetch(`/api/admin/availability/properties/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    const body = await res.json();
    if (!res.ok) return { error: body.error || "Failed to update property" };
    return {};
  }

  async function handleAvailabilitySubmit(e: React.FormEvent) {
    e.preventDefault();
    setSavingAvail(true);
    setAvailMessage("");
    const res = await fetch("/api/admin/availability/manual", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        property_id: Number(id),
        start_date: startDate,
        end_date: endDate,
        available,
        price: available ? price : null,
      }),
    });
    const body = await res.json();
    setSavingAvail(false);
    setAvailMessage(res.ok ? `Updated ${body.datesUpdated} date(s).` : body.error || "Failed to update availability");
  }

  if (!property) return <p className="text-muted-foreground">Loading…</p>;

  return (
    <div>
      <Link
        href="/admin/availability/properties"
        className="admin-eyebrow inline-flex items-center gap-1 text-[#857B6C] transition-colors hover:text-[#23211C]"
      >
        ← Back to properties
      </Link>
      <h1 className="admin-page-title mt-4">{property.name}</h1>
      <p className="admin-subtitle mt-1">{property.code}</p>

      <div className="mt-8 grid md:grid-cols-2 gap-8">
        <div>
          <h2 className="text-sm font-semibold text-foreground mb-3 uppercase tracking-wide">Property Details</h2>
          <PropertyForm initial={property} onSubmit={handleSubmit} submitLabel="Save Changes" />
        </div>

        <div>
          <h2 className="text-sm font-semibold text-foreground mb-3 uppercase tracking-wide">
            Manual Availability &amp; Pricing
          </h2>
          <p className="text-xs text-muted-foreground mb-3">
            Set or correct availability and nightly price for a date range by hand — this is the only option for
            Elivaas-listed properties, and a fallback whenever a live Airbnb lookup fails.
          </p>
          <form onSubmit={handleAvailabilitySubmit} className="rounded-2xl border border-border bg-card p-5 space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">From</label>
                <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
              </div>
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">To</label>
                <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="avail-checkbox"
                checked={available}
                onChange={(e) => setAvailable(e.target.checked)}
              />
              <label htmlFor="avail-checkbox" className="text-sm text-foreground">
                Available for these dates
              </label>
            </div>
            {available && (
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">Nightly price (INR)</label>
                <Input type="number" min={0} value={price} onChange={(e) => setPrice(Number(e.target.value))} />
              </div>
            )}
            <Button type="submit" disabled={savingAvail}>
              {savingAvail ? "Saving..." : "Update Availability"}
            </Button>
            {availMessage && <p className="text-sm text-muted-foreground">{availMessage}</p>}
          </form>
        </div>
      </div>
    </div>
  );
}
