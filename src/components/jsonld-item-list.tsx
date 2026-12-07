const SITE = "https://earthystays.com";

/**
 * schema.org ItemList for listing/hub pages (villas, apartments, a
 * collection, a state, experiences). Caps at 50 items — Google doesn't need
 * the full list to understand the page is a hub linking to these entities,
 * and a longer list adds page weight for no indexing benefit.
 */
export function ItemListJsonLd({
  items,
}: {
  items: Array<{ name: string; url: string; image?: string }>;
}) {
  if (items.length === 0) return null;
  const data = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    itemListElement: items.slice(0, 50).map((item, i) => ({
      "@type": "ListItem",
      position: i + 1,
      url: item.url.startsWith("http") ? item.url : `${SITE}${item.url}`,
      name: item.name,
      ...(item.image ? { image: item.image } : {}),
    })),
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }}
    />
  );
}
