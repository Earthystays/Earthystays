import Link from "next/link";
import { listFollowUps, listLeads, listStaff } from "@/lib/queries/service";
import { todayIST } from "@/lib/booking/dashboard";
import { bucketFollowUp, type FollowUpBucket } from "@/lib/queries/follow-up-buckets";

export const dynamic = "force-dynamic";
export const metadata = { title: "Follow-ups · Admin" };

const DATE_LONG = new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric" });

const SECTIONS: { bucket: FollowUpBucket; title: string; empty: string }[] = [
  { bucket: "overdue", title: "Overdue", empty: "Nothing overdue." },
  { bucket: "today", title: "Today", empty: "Nothing due today." },
  { bucket: "upcoming", title: "Upcoming", empty: "Nothing scheduled ahead." },
  { bucket: "completed", title: "Completed", empty: "Nothing completed yet." },
];

export default async function FollowUpsPage() {
  const [followUps, leads, staffList] = await Promise.all([listFollowUps(), listLeads(), listStaff()]);
  const leadById = new Map(leads.map((l) => [l.id, l]));
  const staffById = new Map(staffList.map((s) => [s.id, s]));
  const today = todayIST();

  const grouped: Record<FollowUpBucket, typeof followUps> = {
    overdue: [],
    today: [],
    upcoming: [],
    completed: [],
  };
  for (const f of followUps) {
    grouped[bucketFollowUp(f.dueAt, f.isCompleted, today)].push(f);
  }

  return (
    <div>
      <header>
        <h1 className="admin-page-title">Follow-ups</h1>
        <p className="admin-subtitle mt-3">Which guests need attention, across every query.</p>
      </header>

      <div className="mt-6 grid gap-5 lg:grid-cols-2">
        {SECTIONS.map(({ bucket, title, empty }) => (
          <section key={bucket} className="rounded-2xl border border-[hsl(38_18%_88%)] bg-white p-5">
            <h2 className="font-display text-base">
              {title} <span className="admin-numeric text-sm font-normal text-[#8A8072]">({grouped[bucket].length})</span>
            </h2>
            <ul className="mt-3 space-y-2">
              {grouped[bucket].length === 0 && <li className="text-xs text-[#8A8072]">{empty}</li>}
              {grouped[bucket].map((f) => {
                const lead = leadById.get(f.leadId);
                const staffMember = f.assignedStaffId ? staffById.get(f.assignedStaffId) : undefined;
                return (
                  <li key={f.id} className="rounded-lg border border-[hsl(38_18%_90%)] px-3 py-2">
                    <Link href={`/admin/queries/${f.leadId}`} className="block hover:underline">
                      <p className="truncate text-xs font-medium text-[#2A2A2A]">{lead?.guestName ?? "Unknown guest"}</p>
                    </Link>
                    <p className="admin-numeric mt-0.5 text-[11px] text-[#8A8072]">
                      {DATE_LONG.format(new Date(f.dueAt))}
                      {staffMember && <span> · {staffMember.name}</span>}
                    </p>
                    {f.note && <p className="mt-0.5 text-[11px] text-[#8A8072]">{f.note}</p>}
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
