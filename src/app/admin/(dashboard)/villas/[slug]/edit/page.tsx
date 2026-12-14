import { eq } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb } from "@/db/client";
import * as schema from "@/db/schema";
import { getVillaBySlugWithHidden } from "@/lib/data/villas";
import { getAllDestinations } from "@/lib/data/locations";
import { getAllCollections } from "@/lib/data/collections";
import { getAllExperiences } from "@/lib/data/experiences";
import { INDIAN_STATES } from "@/lib/india-states";
import {
  VILLA_AMENITIES,
  VILLA_FACILITIES,
  CANCELLATION_PRESETS,
  MEAL_PRESETS,
} from "../../new/constants";
import { NewVillaForm } from "../../new/form";
import { villaToFormValues } from "../../villa-to-values";
import { UnitsEditor } from "./units-editor";
import { BookableToggle } from "./bookable-toggle";
import { PropertyIdentity } from "./property-identity";
import { getBlockedDatesForProperty } from "@/lib/data/unit-blocked-dates";
import { getRatesForProperty } from "@/lib/data/unit-rates";
import { getCustomAmenityNames, getCustomFacilityNames } from "@/lib/data/amenities-store";
import { getAmenityIconName } from "@/lib/amenity-icons";

const withIcon = (name: string) => ({ name, iconName: getAmenityIconName(name) });

export const metadata = { title: "Edit villa" };

type PageProps = { params: Promise<{ slug: string }> };

export default async function EditVillaPage({ params }: PageProps) {
  const { slug } = await params;
  const villa = getVillaBySlugWithHidden(slug);
  if (!villa) notFound();

  const propertyRow = await getDb().query.properties.findFirst({
    where: eq(schema.properties.slug, slug),
    columns: { isBookable: true, code: true, internalName: true },
  });

  const customA = getCustomAmenityNames();
  const customF = getCustomFacilityNames();
  const initialValues = villaToFormValues(villa, customA, customF);

  return (
    <div className="max-w-[1180px]">
      <header>
        <Link
          href="/admin/villas"
          className="admin-eyebrow inline-flex items-center gap-1 text-[#857B6C] transition-colors hover:text-[#23211C]"
        >
          ← Back to properties
        </Link>
        <h1 className="admin-page-title mt-4">Edit {villa.name}</h1>
        <p className="admin-subtitle mt-3 max-w-xl">
          Save to publish your changes. To rename the URL, change the slug — the old slug will redirect through the seed if present.
        </p>
      </header>

      {/* key={slug} forces a remount (not just a prop update) when navigating
          client-side between two [slug]/edit routes — otherwise this
          component's useState(initialBookable) never re-initializes for the
          new slug, and a save can silently fire with the PREVIOUS property's
          toggle state (reproduced: saving carried over the prior slug's
          `enabled` value instead of the new page's own). */}
      <BookableToggle key={slug} slug={slug} initialBookable={propertyRow?.isBookable ?? null} />

      {propertyRow && (
        <PropertyIdentity
          key={`identity-${slug}`}
          slug={slug}
          initialCode={propertyRow.code}
          initialInternalName={propertyRow.internalName}
        />
      )}

      <NewVillaForm
        destinations={getAllDestinations().map((d) => ({
          slug: d.slug,
          name: d.name,
          cities: d.cities.map((c) => ({
            slug: c.slug,
            name: c.name,
            locations: (c.locations ?? []).map((l) => ({
              slug: l.slug,
              name: l.name,
            })),
          })),
        }))}
        collections={getAllCollections().map((c) => ({ slug: c.slug, name: c.name }))}
        experienceOptions={getAllExperiences().map((e) => ({
          slug: e.slug,
          name: e.name,
          blurb: e.blurb,
        }))}
        amenities={[...VILLA_AMENITIES, ...customA].map(withIcon)}
        facilities={[...VILLA_FACILITIES, ...customF].map(withIcon)}
        states={[...INDIAN_STATES]}
        cancellationPresets={CANCELLATION_PRESETS.map((p) => ({ ...p }))}
        mealPresets={MEAL_PRESETS.map((p) => ({ ...p }))}
        initialState={{ ok: false, values: initialValues }}
      />

      {(villa.type === "hotel" || villa.type === "hostel") && (
        <UnitsEditor
          slug={villa.slug}
          type={villa.type}
          initialUnits={villa.units ?? []}
          initialBlockedDates={await getBlockedDatesForProperty(villa.slug)}
          initialRates={await getRatesForProperty(villa.slug)}
        />
      )}
    </div>
  );
}
