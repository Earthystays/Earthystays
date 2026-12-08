"use client";

import { PropertyForm } from "../property-form";
import type { AvailabilityPropertyInput } from "@/lib/data/availability-desk";

export default function NewAvailabilityPropertyPage() {
  async function handleSubmit(data: AvailabilityPropertyInput) {
    const res = await fetch("/api/admin/availability/properties", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    const body = await res.json();
    if (!res.ok) return { error: body.error || "Failed to create property" };
    return {};
  }

  return (
    <div>
      <h1 className="admin-page-title mb-6">Add Availability Property</h1>
      <PropertyForm onSubmit={handleSubmit} submitLabel="Add Property" />
    </div>
  );
}
