import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { CheckCircle2, Ban, Clock, PenLine } from "lucide-react";
import { resolveReviewRequestByToken } from "@/lib/reviews/request-service";
import { TokenReviewForm } from "@/components/reviews/token-review-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Share your review · Earthy Stays", robots: { index: false, follow: false } };

function StatusScreen({
  icon,
  heading,
  body,
}: {
  icon: ReactNode;
  heading: string;
  body: string;
}) {
  return (
    <main className="mx-auto flex min-h-[70vh] max-w-md flex-col items-center justify-center px-6 py-16 text-center">
      <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-full bg-muted text-muted-foreground">
        {icon}
      </div>
      <h1 className="font-display text-2xl">{heading}</h1>
      <p className="mt-3 text-sm text-muted-foreground">{body}</p>
      <Link
        href="/"
        className="mt-8 inline-flex items-center justify-center rounded-full border border-border bg-background px-5 py-2.5 text-sm font-medium hover:bg-muted"
      >
        Back to Earthy Stays
      </Link>
    </main>
  );
}

export default async function ReviewTokenPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const resolved = await resolveReviewRequestByToken(token);

  if (resolved.kind === "not_found") {
    return (
      <StatusScreen
        icon={<Ban className="h-6 w-6" />}
        heading="This link isn't valid"
        body="We couldn't find a review request for this link. If you think this is a mistake, reply to the email you received and we'll help."
      />
    );
  }

  if (resolved.kind === "revoked") {
    return (
      <StatusScreen
        icon={<Ban className="h-6 w-6" />}
        heading="This link has been revoked"
        body="This review link is no longer active. If you'd still like to share your feedback, contact us and we'll send a new one."
      />
    );
  }

  if (resolved.kind === "expired") {
    return (
      <StatusScreen
        icon={<Clock className="h-6 w-6" />}
        heading="This link has expired"
        body="Review links stay valid for 30 days after checkout. Contact us if you'd still like to share your feedback and we'll send a fresh link."
      />
    );
  }

  if (resolved.kind === "already_submitted") {
    return (
      <StatusScreen
        icon={<CheckCircle2 className="h-6 w-6" />}
        heading="You've already reviewed this stay"
        body="Thank you — we've already received your review for this booking."
      />
    );
  }

  return (
    <main className="mx-auto max-w-2xl px-5 py-10 sm:py-14">
      <div className="mb-8 overflow-hidden rounded-2xl bg-card shadow-sm ring-1 ring-border/50">
        {resolved.heroImageUrl && (
          <div className="relative h-40 w-full sm:h-52">
            <Image src={resolved.heroImageUrl} alt={resolved.propertyName} fill className="object-cover" priority />
          </div>
        )}
        <div className="flex items-center gap-2 p-5">
          <PenLine className="h-4 w-4 shrink-0 text-primary" />
          <div>
            <p className="font-display text-lg leading-tight">{resolved.propertyName}</p>
            {resolved.propertyPlace && <p className="text-xs text-muted-foreground">{resolved.propertyPlace}</p>}
          </div>
        </div>
      </div>

      <h1 className="font-display text-2xl">How was your stay?</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Hi {resolved.guestName.split(" ")[0] || "there"} — thank you for staying with us. Your review helps other
        travellers, and this link is personal to your stay.
      </p>

      <div className="mt-8">
        <TokenReviewForm
          token={token}
          guestName={resolved.guestName}
          propertyPagePath={resolved.propertyPagePath}
        />
      </div>
    </main>
  );
}
