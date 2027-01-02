/** Place wording for public pages. In Goa the city field only says "North Goa" /
 *  "South Goa" (search filters group on it), so the actual area is taken from
 *  the first part of the locality note: "Vagator, North Goa". */
export function areaName(v: { city?: string; state?: string; locationNote?: string }): string | undefined {
  const city = v.city?.trim();
  if (!city || !/\bgoa$/i.test(city)) return city;
  const area = v.locationNote?.split(",")[0].trim();
  // Ignore notes that are a sentence rather than an area name.
  if (!area || area.length > 30 || area.split(/\s+/).length > 3 || /\bgoa$/i.test(area)) return city;
  return area;
}

export function placeLabel(v: { city?: string; state?: string; locationNote?: string }): string {
  const city = v.city?.trim();
  const area = areaName(v);
  if (area && city && area !== city) return `${area}, ${city}`;
  return [city, v.state].filter(Boolean).join(", ");
}
