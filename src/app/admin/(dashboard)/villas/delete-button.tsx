"use client";

import { useTransition } from "react";
import { Loader2, Trash2 } from "lucide-react";
import { deleteVilla } from "./actions";

export function DeleteVillaButton({ slug, name }: { slug: string; name: string }) {
  const [pending, start] = useTransition();

  function onClick() {
    if (!confirm(`Delete "${name}"? This removes it from data/villas.json.`)) return;
    start(async () => {
      await deleteVilla(slug);
    });
  }

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={pending}
      title={pending ? "Deleting…" : "Delete"}
      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-destructive hover:bg-destructive/10 disabled:opacity-50"
    >
      {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
    </button>
  );
}
