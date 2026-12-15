"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Download, Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { importExperienceAction } from "./import-action";

export function ImportExperienceButton({ onImported }: { onImported?: () => void }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const fd = new FormData();
    fd.set("url", url.trim());
    start(async () => {
      const res = await importExperienceAction(fd);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      toast.success("Imported as a draft. Review and finish the details.");
      setOpen(false);
      setUrl("");
      router.refresh();
      onImported?.();
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={
          <button
            type="button"
            className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-4 py-2 text-sm hover:bg-muted"
          />
        }
      >
        <Download className="h-4 w-4" />
        Import from Airbnb
      </DialogTrigger>
      <DialogContent className="!max-w-xl p-0">
        <div className="border-b border-border/60 bg-muted/30 px-6 py-5">
          <DialogTitle className="font-display text-2xl font-bold">
            Import an experience
          </DialogTitle>
          <DialogDescription className="mt-1 !text-sm text-muted-foreground">
            Paste an Airbnb experience link. A draft is created with the name,
            description, rating and photos; you finish the rest.
          </DialogDescription>
        </div>
        <form onSubmit={submit} className="grid gap-4 px-6 py-5">
          <Input
            type="url"
            autoFocus
            value={url}
            onChange={(e) => {
              setUrl(e.target.value);
              setError(null);
            }}
            placeholder="https://www.airbnb.co.in/experiences/…"
            className="h-11"
          />
          {error && <p className="text-sm text-red-600">{error}</p>}
          <div className="flex justify-end">
            <Button type="submit" disabled={pending || !url.trim()} className="rounded-full">
              {pending ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : null}
              Import
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
