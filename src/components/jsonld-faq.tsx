/**
 * schema.org FAQPage JSON-LD. Pass real Q&A content — Google explicitly
 * disallows FAQPage markup for anything other than genuine, visible-on-page
 * question/answer content (no padding, no marketing copy dressed as a
 * question) and will ignore or penalize markup that doesn't match what's
 * actually on the page.
 */
export function FaqJsonLd({
  faqs,
}: {
  faqs: Array<{ question: string; answer: string }>;
}) {
  if (faqs.length === 0) return null;
  const data = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((f) => ({
      "@type": "Question",
      name: f.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: f.answer,
      },
    })),
  };

  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }}
    />
  );
}
