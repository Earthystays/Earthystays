"use client";

import { useTransition } from "react";
import { Mail, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { sendBookingConfirmationEmailAction } from "../actions";

export function SendConfirmationButton({
  bookingId,
  guestEmail,
}: {
  bookingId: string;
  guestEmail: string | null;
}) {
  const [pending, startTransition] = useTransition();

  function send() {
    startTransition(async () => {
      const result = await sendBookingConfirmationEmailAction(bookingId);
      if (!result.ok) {
        toast.error(result.error ?? "Could not send confirmation email");
      } else {
        toast.success(`Confirmation emailed to ${guestEmail}`);
      }
    });
  }

  if (!guestEmail) {
    return (
      <span
        className="inline-flex items-center gap-1.5 rounded-full border border-[hsl(38_18%_88%)] px-3 py-1.5 text-xs font-medium text-[#A79E8E]"
        title="No guest email on file"
      >
        <Mail className="h-3.5 w-3.5" />
        Email confirmation
      </span>
    );
  }

  return (
    <button
      type="button"
      onClick={send}
      disabled={pending}
      className="inline-flex items-center gap-1.5 rounded-full border border-[hsl(38_18%_88%)] bg-white px-3 py-1.5 text-xs font-medium text-[#4A4235] transition-colors hover:bg-[hsl(38_30%_93%)] disabled:opacity-60"
    >
      {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Mail className="h-3.5 w-3.5" />}
      Email confirmation
    </button>
  );
}
