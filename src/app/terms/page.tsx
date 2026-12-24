import type { Metadata } from "next";

export const metadata: Metadata = { title: "Terms" };

const LAST_UPDATED = "24 December 2026";

export default function TermsPage() {
  return (
    <div className="container-page py-16 max-w-3xl">
      <h1 className="font-display text-4xl">Terms of use</h1>
      <p className="mt-3 text-sm text-muted-foreground">
        Last updated: {LAST_UPDATED}
      </p>

      <div className="mt-8 space-y-10 text-muted-foreground leading-relaxed">
        <p>
          These terms govern your use of earthystays.com and any inquiry,
          booking, or stay arranged through it. By using the site or sending
          us an inquiry, you agree to them. If you don&apos;t agree, please
          don&apos;t use the site.
        </p>

        <section>
          <h2 className="font-display text-2xl text-foreground">
            1. Who we are
          </h2>
          <p className="mt-3">
            Earthy Stays (&quot;we&quot;, &quot;us&quot;) operates
            earthystays.com, listing villas, apartments, hotels, hostels,
            and local experiences across India. The site is run by
            Earthystays (GSTIN 30BBJPB9966R1ZZ), registered at B-4, Calaco
            Nest, Candolim, Goa 403515.
          </p>
        </section>

        <section>
          <h2 className="font-display text-2xl text-foreground">
            2. Our role in your booking
          </h2>
          <p className="mt-3">
            For most properties on Earthy Stays, our team manages the
            listing, confirms availability, and coordinates your stay
            directly — we act as the booking party, not merely a
            directory. For properties listed by independent hosts, we
            facilitate the booking and payment on the host&apos;s behalf;
            the host remains responsible for the property and the stay
            itself. We&apos;ll always be clear in your confirmation about
            who you&apos;re ultimately staying with.
          </p>
        </section>

        <section>
          <h2 className="font-display text-2xl text-foreground">
            3. Eligibility &amp; accounts
          </h2>
          <p className="mt-3">
            You must be at least 18 years old to make a booking or create
            an account. You&apos;re responsible for keeping your account
            password confidential and for all activity under your account.
            Tell us immediately if you suspect unauthorised use.
          </p>
        </section>

        <section>
          <h2 className="font-display text-2xl text-foreground">
            4. Inquiries &amp; bookings
          </h2>
          <p className="mt-3">
            Submitting an inquiry is a request, not a confirmed booking.
            Prices, availability, and photos shown on the site are
            indicative and subject to confirmation by our team at the time
            you inquire. A booking is confirmed only once we send you
            written confirmation (email or WhatsApp) and, where payment is
            required, once that payment is received.
          </p>
        </section>

        <section>
          <h2 className="font-display text-2xl text-foreground">
            5. Pricing &amp; payment
          </h2>
          <p className="mt-3">
            Prices are shown in Indian Rupees (₹) and exclude applicable
            taxes unless stated otherwise. Once we support online payment,
            it will be processed by a third-party payment gateway (such as
            Razorpay or Cashfree) — we don&apos;t store your full card or
            bank details.{" "}
            <strong>
              [PLACEHOLDER — confirm accepted payment methods, deposit vs.
              full-payment policy, and currency/surcharge rules once your
              payment gateway is live]
            </strong>
            .
          </p>
        </section>

        <section>
          <h2 className="font-display text-2xl text-foreground">
            6. Cancellations &amp; refunds
          </h2>
          <p className="mt-3">Unless your booking confirmation says otherwise:</p>
          <ul className="mt-2 list-disc space-y-1.5 pl-5">
            <li>Cancelled 15+ days before check-in: full refund.</li>
            <li>Cancelled 7–14 days before check-in: 50% refund.</li>
            <li>Cancelled less than 7 days before check-in: no refund.</li>
          </ul>
          <p className="mt-3">
            Some properties or peak-season/festival bookings may carry
            different, stricter terms — these will be stated in your
            booking confirmation and take priority over the schedule above.
            Refunds, where due, are returned to the original payment method
            within 7 business days.
          </p>
        </section>

        <section>
          <h2 className="font-display text-2xl text-foreground">
            7. Your responsibilities as a guest
          </h2>
          <ul className="mt-2 list-disc space-y-1.5 pl-5">
            <li>Provide accurate guest counts, contact, and ID details when asked.</li>
            <li>Follow each property&apos;s house rules (shown on its listing or confirmation).</li>
            <li>Take reasonable care of the property and report any damage promptly.</li>
            <li>
              Pay for any damage you or your group cause beyond normal wear
              and tear, at the host&apos;s reasonable assessment.
            </li>
            <li>Not use the property for any unlawful purpose or exceed the stated occupancy.</li>
          </ul>
        </section>

        <section>
          <h2 className="font-display text-2xl text-foreground">
            8. Listing with us (hosts)
          </h2>
          <p className="mt-3">
            If you list a property with Earthy Stays, you confirm you have
            the legal right to rent it out, that your listing details are
            accurate, and that you&apos;ll honour bookings we confirm on
            your behalf. Payouts are subject to completing our KYC process
            (legal name, PAN, GSTIN where applicable, and bank details) and
            our then-current commission terms, which we&apos;ll agree with
            you separately.
          </p>
        </section>

        <section>
          <h2 className="font-display text-2xl text-foreground">
            9. Reviews &amp; user content
          </h2>
          <p className="mt-3">
            If you submit a review or other content, you confirm it&apos;s
            honest, based on a genuine stay, and doesn&apos;t infringe
            anyone&apos;s rights. We may moderate, edit for length/clarity,
            decline to publish, or remove any review or content at our
            discretion, including content that is abusive, fake, or
            off-topic.
          </p>
        </section>

        <section>
          <h2 className="font-display text-2xl text-foreground">
            10. Intellectual property
          </h2>
          <p className="mt-3">
            The Earthy Stays name, logo, and the site&apos;s design, text,
            and photography (other than host- or guest-submitted content)
            belong to us or our licensors. You may not copy, reuse, or
            republish them without our written permission.
          </p>
        </section>

        <section>
          <h2 className="font-display text-2xl text-foreground">
            11. Third-party services
          </h2>
          <p className="mt-3">
            The site links to or integrates with third-party services —
            including WhatsApp, Google Sign-In, and (once live) a payment
            gateway. Your use of those services is governed by their own
            terms, and we&apos;re not responsible for them.
          </p>
        </section>

        <section>
          <h2 className="font-display text-2xl text-foreground">
            12. Disclaimers
          </h2>
          <p className="mt-3">
            We try to keep listings, pricing, and availability accurate, but
            we don&apos;t guarantee the site is error-free or that any
            specific property will be available. Properties are provided by
            us or by independent hosts &quot;as is&quot;, and photos may
            differ slightly from the property at the time of your stay due
            to seasonal or minor changes.
          </p>
        </section>

        <section>
          <h2 className="font-display text-2xl text-foreground">
            13. Limitation of liability
          </h2>
          <p className="mt-3">
            To the maximum extent permitted by law, Earthy Stays&apos;
            total liability to you for any claim arising from a booking is
            limited to the amount you paid for that booking. We&apos;re not
            liable for indirect, incidental, or consequential losses, or for
            acts or omissions of an independent host or third-party service
            provider beyond our reasonable control. Nothing in these terms
            limits liability that cannot be limited under applicable law.
          </p>
        </section>

        <section>
          <h2 className="font-display text-2xl text-foreground">
            14. Indemnity
          </h2>
          <p className="mt-3">
            You agree to compensate us for any loss or claim arising from
            your breach of these terms, misuse of the site, or damage you
            cause at a property, except where that loss was caused by our
            own negligence or wrongdoing.
          </p>
        </section>

        <section>
          <h2 className="font-display text-2xl text-foreground">
            15. Governing law &amp; disputes
          </h2>
          <p className="mt-3">
            These terms are governed by the laws of India. Any dispute will
            be subject to the exclusive jurisdiction of the courts of
            Panaji, Goa.
          </p>
        </section>

        <section>
          <h2 className="font-display text-2xl text-foreground">
            16. Changes to these terms
          </h2>
          <p className="mt-3">
            We may update these terms from time to time; continuing to use
            the site after a change means you accept the updated terms. For
            an already-confirmed booking, the terms in place at the time you
            booked will apply.
          </p>
        </section>

        <section>
          <h2 className="font-display text-2xl text-foreground">
            17. Contact us
          </h2>
          <p className="mt-3">
            Questions about these terms? Email{" "}
            <a href="mailto:reservations@earthyrooms.com" className="underline">
              reservations@earthyrooms.com
            </a>{" "}
            or call +91 9657100004.
          </p>
        </section>
      </div>

      <p className="mt-12 rounded-lg border border-dashed border-border bg-muted/30 p-4 text-xs text-muted-foreground">
        This is a starting draft prepared to replace placeholder copy, based
        on how the site currently works. It is not a substitute for legal
        advice — please have it reviewed by a qualified lawyer, and fill in
        the bracketed placeholders above (especially cancellation terms and
        jurisdiction), before relying on it.
      </p>
    </div>
  );
}
