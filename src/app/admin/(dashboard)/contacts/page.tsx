import { Users } from "lucide-react";
import { listContacts } from "@/lib/queries/contacts";
import { resolveSegment } from "@/lib/queries/segments";
import { AddContactForm } from "./add-contact-form";
import { ContactRow } from "./contact-row";

export const dynamic = "force-dynamic";
export const metadata = { title: "Contacts · Admin" };

export default async function ContactsPage() {
  const [contacts, previousGuests] = await Promise.all([
    listContacts(),
    resolveSegment("previous_guests"),
  ]);

  const optedIn = contacts.filter((c) => c.isOptedIn).length;
  const suppressed = contacts.filter((c) => c.status === "suppressed").length;

  return (
    <div className="grid min-w-0">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="admin-page-title">Contacts</h1>
          <p className="admin-subtitle mt-3">Manage your guest contacts, consent and audience segments.</p>
        </div>
        <AddContactForm />
      </header>

      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-[hsl(38_18%_88%)] bg-white px-4 py-3">
          <p className="admin-numeric text-2xl font-semibold text-[#23211C]">{contacts.length}</p>
          <p className="mt-1 text-[11px] text-[#8A8072]">Total contacts</p>
        </div>
        <div className="rounded-xl border border-[hsl(38_18%_88%)] bg-white px-4 py-3">
          <p className="admin-numeric text-2xl font-semibold text-[#3E6B4C]">{optedIn}</p>
          <p className="mt-1 text-[11px] text-[#8A8072]">Marketing opted-in</p>
        </div>
        <div className="rounded-xl border border-[hsl(38_18%_88%)] bg-white px-4 py-3">
          <p className="admin-numeric text-2xl font-semibold text-[#B84A45]">{suppressed}</p>
          <p className="mt-1 text-[11px] text-[#8A8072]">Suppressed</p>
        </div>
        <div className="rounded-xl border border-[hsl(38_18%_88%)] bg-white px-4 py-3">
          <p className="admin-numeric text-2xl font-semibold text-[#23211C]">{previousGuests.length}</p>
          <p className="mt-1 text-[11px] text-[#8A8072]">Previous guests</p>
        </div>
      </div>

      <section className="mt-5 min-w-0 overflow-hidden rounded-2xl border border-[hsl(38_18%_88%)] bg-white">
        {contacts.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 px-6 py-16 text-center">
            <Users className="h-8 w-8 text-[#8A8072]" strokeWidth={1.5} />
            <p className="text-sm text-[#8A8072]">
              No contacts yet — they&apos;re added automatically from new queries, or add one directly.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="whitespace-nowrap border-b border-[hsl(38_18%_92%)] text-left text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#857B6C]">
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Phone</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Source</th>
                  <th className="px-4 py-3">Consent</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody>
                {contacts.map((c) => (
                  <ContactRow key={c.id} contact={c} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
