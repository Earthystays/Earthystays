"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Ban } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { cancelBookingAction } from "../actions";

export function CancelBookingButton({ bookingId, bookingNumber }: { bookingId: string; bookingNumber: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [pending, start] = useTransition();

  function confirmCancel() {
    start(async () => {
      const result = await cancelBookingAction(bookingId, reason);
      if (!result.ok) {
        toast.error(result.error ?? "Could not cancel booking");
        return;
      }
      toast.success(`Booking ${bookingNumber} cancelled`);
      setOpen(false);
      setReason("");
      router.refresh();
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <Button
            variant="destructive"
            className="inline-flex items-center gap-1.5 rounded-full !h-auto px-3 py-1.5 text-xs font-medium"
          />
        }
      >
        <Ban className="h-3.5 w-3.5" />
        Cancel booking
      </DialogTrigger>
      <DialogContent>
        <DialogHeaderBlock bookingNumber={bookingNumber} />
        <div className="grid gap-1.5">
          <Label htmlFor="cancel-reason" className="text-xs text-[#8A8072]">
            Reason (optional, visible in the audit log)
          </Label>
          <Textarea
            id="cancel-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Guest requested cancellation"
            rows={3}
          />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} disabled={pending}>
            Keep booking
          </Button>
          <Button variant="destructive" onClick={confirmCancel} disabled={pending}>
            {pending ? "Cancelling…" : "Cancel booking"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DialogHeaderBlock({ bookingNumber }: { bookingNumber: string }) {
  return (
    <div className="flex flex-col gap-2">
      <DialogTitle>Cancel booking {bookingNumber}?</DialogTitle>
      <DialogDescription>
        This releases the dates back to the calendar immediately. The guest is not notified automatically — let them
        know separately if needed. This cannot be undone from here.
      </DialogDescription>
    </div>
  );
}
