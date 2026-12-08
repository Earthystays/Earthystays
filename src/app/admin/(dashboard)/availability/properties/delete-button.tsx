"use client";

import { useRouter } from "next/navigation";

export function DeleteButton({ id, name }: { id: number; name: string }) {
  const router = useRouter();

  async function handleDelete() {
    if (!confirm(`Remove "${name}" from the Availability search? This cannot be undone.`)) return;
    await fetch(`/api/admin/availability/properties/${id}`, { method: "DELETE" });
    router.refresh();
  }

  return (
    <button type="button" onClick={handleDelete} className="text-destructive hover:underline">
      Delete
    </button>
  );
}
