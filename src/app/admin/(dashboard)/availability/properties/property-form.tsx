"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { AvailabilityProperty, AvailabilityPropertyInput } from "@/lib/data/availability-desk";

interface Props {
  initial?: AvailabilityProperty;
  onSubmit: (data: AvailabilityPropertyInput) => Promise<{ error?: string }>;
  submitLabel: string;
}

const COMMON_TYPES = ["1BHK", "2BHK", "3BHK", "4BHK", "5BHK", "6BHK", "7BHK", "8BHK", "9BHK"];

export function PropertyForm({ initial, onSubmit, submitLabel }: Props) {
  const router = useRouter();
  const [name, setName] = useState(initial?.name || "");
  const [code, setCode] = useState(initial?.code || "");
  const [propertyType, setPropertyType] = useState(initial?.property_type || "2BHK");
  const [maxGuests, setMaxGuests] = useState(initial?.max_guests || 4);
  const [hostName, setHostName] = useState(initial?.host_name || "");
  const [location, setLocation] = useState(initial?.location || "");
  const [listingUrl, setListingUrl] = useState(initial?.airbnb_url || "");
  const [active, setActive] = useState(initial?.active ?? 1);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    const result = await onSubmit({
      name,
      code,
      property_type: propertyType,
      max_guests: Number(maxGuests),
      host_name: hostName || null,
      location: location || null,
      airbnb_url: listingUrl || null,
      active: active ? 1 : 0,
    });
    setSaving(false);
    if (result.error) {
      setError(result.error);
    } else {
      router.push("/admin/availability/properties");
      router.refresh();
    }
  }

  return (
    <form onSubmit={handleSubmit} className="rounded-2xl border border-border bg-card p-6 max-w-2xl">
      <div className="grid grid-cols-2 gap-4 mb-4">
        <div className="col-span-2">
          <label className="block text-xs font-medium text-muted-foreground mb-1">Property name</label>
          <Input value={name} onChange={(e) => setName(e.target.value)} required />
        </div>
        <div>
          <label className="block text-xs font-medium text-muted-foreground mb-1">Property code</label>
          <Input value={code} onChange={(e) => setCode(e.target.value)} required placeholder="ES-GA-201" />
        </div>
        <div>
          <label className="block text-xs font-medium text-muted-foreground mb-1">Max guests</label>
          <Input
            type="number"
            min={1}
            value={maxGuests}
            onChange={(e) => setMaxGuests(Number(e.target.value))}
            required
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-muted-foreground mb-1">Property type</label>
          <Input
            value={propertyType}
            onChange={(e) => setPropertyType(e.target.value)}
            required
            list="property-types"
          />
          <datalist id="property-types">
            {COMMON_TYPES.map((t) => (
              <option key={t} value={t} />
            ))}
          </datalist>
        </div>
        <div>
          <label className="block text-xs font-medium text-muted-foreground mb-1">Host name</label>
          <Input value={hostName} onChange={(e) => setHostName(e.target.value)} />
        </div>
        <div className="col-span-2">
          <label className="block text-xs font-medium text-muted-foreground mb-1">Location</label>
          <Input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="e.g. Candolim, North Goa" />
        </div>
        <div className="col-span-2">
          <label className="block text-xs font-medium text-muted-foreground mb-1">
            Listing URL <span className="font-normal text-muted-foreground/70">(Airbnb or Elivaas — optional, no live pricing without an Airbnb link)</span>
          </label>
          <Input
            type="url"
            value={listingUrl}
            onChange={(e) => setListingUrl(e.target.value)}
            placeholder="https://www.airbnb.co.in/rooms/... or https://agent.elivaas.com/..."
          />
        </div>
        {initial && (
          <div className="col-span-2 flex items-center gap-2">
            <input
              type="checkbox"
              checked={!!active}
              onChange={(e) => setActive(e.target.checked ? 1 : 0)}
              id="active"
            />
            <label htmlFor="active" className="text-sm text-foreground">
              Active (include in searches)
            </label>
          </div>
        )}
      </div>
      {error && <p className="text-sm text-destructive mb-3">{error}</p>}
      <Button type="submit" disabled={saving}>
        {saving ? "Saving..." : submitLabel}
      </Button>
    </form>
  );
}
