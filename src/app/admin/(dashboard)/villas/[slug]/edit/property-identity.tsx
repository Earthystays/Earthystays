"use client";

import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { setPropertyIdentityAction } from "../../actions";

export function PropertyIdentity({
  slug,
  initialCode,
  initialInternalName,
}: {
  slug: string;
  initialCode: string | null;
  initialInternalName: string | null;
}) {
  const [code, setCode] = useState(initialCode ?? "");
  const [internalName, setInternalName] = useState(initialInternalName ?? "");
  const [saved, setSaved] = useState({ code: initialCode ?? "", internalName: initialInternalName ?? "" });
  const [pending, startTransition] = useTransition();
  const dirty = code !== saved.code || internalName !== saved.internalName;

  function save() {
    startTransition(async () => {
      const result = await setPropertyIdentityAction(slug, { code, internalName });
      if (!result.ok) {
        toast.error(result.error);
      } else {
        setSaved({ code, internalName });
        toast.success("Property identity saved");
      }
    });
  }

  return (
    <section className="mt-6 rounded-2xl border border-[hsl(38_18%_88%)] bg-white p-5">
      <h2 className="admin-card-title text-base">Property identity</h2>
      <p className="mt-1 text-xs text-[#8A8072]">
        Admin/host-only — never shown to guests or on the public website. The internal name is what hosts see on
        their own dashboard, independent of whatever name the public listing uses.
      </p>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1.5 block text-xs font-medium text-[#857B6C]" htmlFor={`code-${slug}`}>
            Property code
          </label>
          <input
            id={`code-${slug}`}
            type="text"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="e.g. ES-GA-123"
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring/40"
          />
          <p className="mt-1 text-[11px] text-[#8A8072]">
            Searchable in the New Booking property picker. Set this to the SAME code as the matching Availability
            Desk property to link the two — must be unique across all listings.
          </p>
        </div>
        <div>
          <label className="mb-1.5 block text-xs font-medium text-[#857B6C]" htmlFor={`internal-name-${slug}`}>
            Internal name
          </label>
          <input
            id={`internal-name-${slug}`}
            type="text"
            value={internalName}
            onChange={(e) => setInternalName(e.target.value)}
            placeholder="Guests won't see this"
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring/40"
          />
          <p className="mt-1 text-[11px] text-[#8A8072]">Shown to hosts and admins in place of the public name.</p>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-end gap-3">
        {dirty && !pending && <span className="text-[11px] text-[#8A8072]">Unsaved change</span>}
        <button
          type="button"
          onClick={save}
          disabled={pending || !dirty}
          className="inline-flex items-center gap-2 rounded-full bg-[#5D7050] px-4 py-2 text-xs font-medium text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {pending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          Save
        </button>
      </div>
    </section>
  );
}
