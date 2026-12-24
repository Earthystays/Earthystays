import type { Metadata } from "next";

export const metadata: Metadata = { title: "Privacy" };

const LAST_UPDATED = "24 December 2026";

export default function PrivacyPage() {
  return (
    <div className="container-page py-16 max-w-3xl">
      <h1 className="font-display text-4xl">Privacy policy</h1>
      <p className="mt-3 text-sm text-muted-foreground">
        Last updated: {LAST_UPDATED}
      </p>

      <div className="mt-8 space-y-10 text-muted-foreground leading-relaxed">
        <p>
          This policy explains what personal information Earthy Stays
          (&quot;Earthy Stays&quot;, &quot;we&quot;, &quot;us&quot;) collects
          through earthystays.com and the WhatsApp numbers and email
          addresses we publish, why we collect it, who we share it with, and
          the choices you have. It applies to guests, hosts/partners, and
          anyone who contacts us.
        </p>

        <section>
          <h2 className="font-display text-2xl text-foreground">
            1. Who we are
          </h2>
          <p className="mt-3">
            Earthy Stays is a villa, apartment, and experience booking brand
            operating earthystays.com, run by Earthystays (GSTIN
            30BBJPB9966R1ZZ), registered at B-4, Calaco Nest, Candolim, Goa
            403515. You can reach us at{" "}
            <a href="mailto:reservations@earthyrooms.com" className="underline">
              reservations@earthyrooms.com
            </a>{" "}
            or +91 9657100004 / +91 9657200004.
          </p>
        </section>

        <section>
          <h2 className="font-display text-2xl text-foreground">
            2. Information we collect
          </h2>
          <p className="mt-3 font-medium text-foreground">
            Information you give us directly:
          </p>
          <ul className="mt-2 list-disc space-y-1.5 pl-5">
            <li>
              <strong>Inquiries:</strong> your name, phone number, travel
              dates, guest count, and any message you include when you
              inquire about a property or experience.
            </li>
            <li>
              <strong>Account registration:</strong> your name, email
              address, and password (or your Google account profile if you
              sign in with Google).
            </li>
            <li>
              <strong>Reviews:</strong> your name, email address, and the
              review content you submit.
            </li>
            <li>
              <strong>Hosting with us:</strong> if you list a property, your
              property details and, for payouts, your legal name, PAN,
              GSTIN, business address, and bank account details (tokenised —
              we don&apos;t store full account numbers in the clear) through
              our host onboarding (KYC) process.
            </li>
            <li>
              <strong>Communications:</strong> anything you send us by
              email, WhatsApp, or phone.
            </li>
          </ul>
          <p className="mt-4 font-medium text-foreground">
            Information collected automatically:
          </p>
          <ul className="mt-2 list-disc space-y-1.5 pl-5">
            <li>
              Usage data such as pages viewed, searches, and which
              properties you look at, via Google Analytics, Meta (Facebook)
              Pixel, and Microsoft Clarity.
            </li>
            <li>
              Standard web request data (IP address, browser/device type,
              referring page) collected by our hosting infrastructure and
              the analytics tools above.
            </li>
          </ul>
        </section>

        <section>
          <h2 className="font-display text-2xl text-foreground">
            3. Cookies &amp; similar technologies
          </h2>
          <p className="mt-3">
            We use a small number of cookies to run the site and understand
            how it&apos;s used:
          </p>
          <ul className="mt-2 list-disc space-y-1.5 pl-5">
            <li>
              <strong>Session cookies</strong> — keep you signed in to your
              account; expire automatically.
            </li>
            <li>
              <strong>Analytics &amp; advertising cookies</strong> — set by
              Google Analytics and Meta Pixel to measure traffic and the
              performance of our marketing.
            </li>
          </ul>
          <p className="mt-3">
            You can block or delete cookies in your browser settings, and
            opt out of Google Analytics using Google&apos;s{" "}
            <a
              href="https://tools.google.com/dlpage/gaoptout"
              className="underline"
              target="_blank"
              rel="noopener noreferrer"
            >
              browser add-on
            </a>
            . Blocking cookies may affect how parts of the site work.
          </p>
        </section>

        <section>
          <h2 className="font-display text-2xl text-foreground">
            4. How we use your information
          </h2>
          <ul className="mt-2 list-disc space-y-1.5 pl-5">
            <li>To respond to inquiries and arrange your stay or experience.</li>
            <li>To create and manage your account and wishlist.</li>
            <li>To process payments once you confirm a booking.</li>
            <li>
              To send booking confirmations, receipts, and (if you agree)
              requests to review a past stay.
            </li>
            <li>
              To contact you about your inquiry by WhatsApp, if you reach us
              through WhatsApp or opt in to WhatsApp updates.
            </li>
            <li>
              To understand how people use the site and improve it, and to
              measure our marketing.
            </li>
            <li>
              To screen and pay out hosts, including verifying the KYC
              details above where required by payment or tax rules.
            </li>
            <li>To meet legal, tax, and regulatory obligations.</li>
          </ul>
        </section>

        <section>
          <h2 className="font-display text-2xl text-foreground">
            5. Who we share information with
          </h2>
          <p className="mt-3">We share personal information with:</p>
          <ul className="mt-2 list-disc space-y-1.5 pl-5">
            <li>
              <strong>The property host or our on-ground team</strong> for
              any stay or experience you inquire about or book, so they can
              fulfil it.
            </li>
            <li>
              <strong>Service providers</strong> who run parts of our
              infrastructure on our behalf: Resend (transactional email),
              Meta/WhatsApp Cloud API (WhatsApp notifications), and, once
              live, a payment gateway such as Razorpay or Cashfree for
              processing bookings. These providers may only use your data
              to provide their service to us.
            </li>
            <li>
              <strong>Analytics providers</strong> — Google, Meta, and
              Microsoft, as described in &quot;Cookies&quot; above. Where we
              send Meta identifying details like your email or phone number
              for ad-measurement purposes, we hash them first (one-way,
              irreversible) before sending.
            </li>
            <li>
              <strong>Our internal lead-tracking tools</strong>, used only
              by our own team to manage inquiries.
            </li>
            <li>
              <strong>Law enforcement or regulators</strong>, where required
              by law.
            </li>
          </ul>
          <p className="mt-3">
            We do not sell your personal information.
          </p>
        </section>

        <section>
          <h2 className="font-display text-2xl text-foreground">
            6. How long we keep it
          </h2>
          <p className="mt-3">
            We keep inquiry, booking, and account information for as long as
            your account is active, and for up to 7 years after your last
            booking to meet Indian tax and accounting record-keeping
            requirements. Host KYC and payout records are kept for the same
            period, or longer if required by applicable financial
            regulations.
          </p>
        </section>

        <section>
          <h2 className="font-display text-2xl text-foreground">
            7. Your rights
          </h2>
          <p className="mt-3">
            You can ask us to access, correct, or delete the personal
            information we hold about you, or to tell you more about how
            it&apos;s used, by emailing{" "}
            <a href="mailto:reservations@earthyrooms.com" className="underline">
              reservations@earthyrooms.com
            </a>
            . We&apos;ll respond within a reasonable time and may need to
            verify your identity first. If you&apos;re in India, these are
            your rights as a Data Principal under the Digital Personal Data
            Protection Act, 2023; if you&apos;re elsewhere, you may have
            equivalent rights under your local law (for example the GDPR in
            the EU/UK).
          </p>
        </section>

        <section>
          <h2 className="font-display text-2xl text-foreground">
            8. Children
          </h2>
          <p className="mt-3">
            Earthy Stays is not directed at children under 18, and we do not
            knowingly collect personal information from children. If you
            believe a child has provided us personal information, contact us
            and we&apos;ll remove it.
          </p>
        </section>

        <section>
          <h2 className="font-display text-2xl text-foreground">
            9. International visitors
          </h2>
          <p className="mt-3">
            We&apos;re based in India and our servers are located in India.
            If you&apos;re visiting from outside India, your information
            will be transferred to and processed in India, which may have
            different data protection laws than your home country.
          </p>
        </section>

        <section>
          <h2 className="font-display text-2xl text-foreground">
            10. Security
          </h2>
          <p className="mt-3">
            We use reasonable technical and organisational measures —
            including encrypted connections (HTTPS) and secure password
            storage — to protect your information. No system is completely
            secure, and we can&apos;t guarantee absolute security.
          </p>
        </section>

        <section>
          <h2 className="font-display text-2xl text-foreground">
            11. Changes to this policy
          </h2>
          <p className="mt-3">
            We may update this policy from time to time. We&apos;ll change
            the &quot;Last updated&quot; date above when we do, and post the
            revised policy here.
          </p>
        </section>

        <section>
          <h2 className="font-display text-2xl text-foreground">
            12. Grievance officer
          </h2>
          <p className="mt-3">
            In accordance with the Information Technology Act, 2000 and
            rules made thereunder, the Grievance Officer for Earthy Stays
            is:{" "}
            <strong>[PLACEHOLDER — name and designation]</strong>, reachable
            at{" "}
            <a href="mailto:reservations@earthyrooms.com" className="underline">
              reservations@earthyrooms.com
            </a>
            , +91 9657100004, B-4, Calaco Nest, Candolim, Goa 403515.
          </p>
        </section>

        <section>
          <h2 className="font-display text-2xl text-foreground">
            13. Contact us
          </h2>
          <p className="mt-3">
            Questions about this policy? Email{" "}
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
        the bracketed placeholders above, before relying on it.
      </p>
    </div>
  );
}
