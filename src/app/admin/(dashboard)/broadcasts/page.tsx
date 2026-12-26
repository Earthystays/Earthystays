import Link from "next/link";
import { Megaphone, Send } from "lucide-react";
import { listCampaigns } from "@/lib/queries/campaigns";
import { listContacts } from "@/lib/queries/contacts";

export const dynamic = "force-dynamic";
export const metadata = { title: "Broadcasts · Admin" };

const STATUS_PILL: Record<string, string> = {
  DRAFT: "bg-[hsl(38_18%_92%)] text-[#8A8072]",
  PENDING_APPROVAL: "bg-[#F5E3CC] text-[#B36B1E]",
  APPROVED: "bg-[#D8E9DD] text-[#3E6B4C]",
  COMPLETED: "bg-[#EDE5F7] text-[#6B5091]",
  ARCHIVED: "bg-[hsl(38_18%_92%)] text-[#8A8072]",
};

const DATE_SHORT = new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short", year: "numeric" });

export default async function BroadcastsPage() {
  const [campaigns, contacts] = await Promise.all([listCampaigns(), listContacts()]);
  const optedIn = contacts.filter((c) => c.isOptedIn && c.status === "active").length;
  const active = campaigns.filter((c) => c.status === "PENDING_APPROVAL" || c.status === "APPROVED").length;
  const completed = campaigns.filter((c) => c.status === "COMPLETED").length;

  return (
    <div className="grid min-w-0">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="admin-page-title">Broadcasts</h1>
          <p className="admin-subtitle mt-3">Manage WhatsApp and Instagram marketing campaigns.</p>
        </div>
        <Link
          href="/admin/broadcasts/new"
          className="inline-flex items-center gap-2 rounded-full bg-[#3E4A3A] px-4 py-2 text-xs font-medium text-white hover:bg-[#2F3A2D]"
        >
          <Send className="h-3.5 w-3.5" />
          Create Campaign
        </Link>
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
          <p className="admin-numeric text-2xl font-semibold text-[#B36B1E]">{active}</p>
          <p className="mt-1 text-[11px] text-[#8A8072]">Active campaigns</p>
        </div>
        <div className="rounded-xl border border-[hsl(38_18%_88%)] bg-white px-4 py-3">
          <p className="admin-numeric text-2xl font-semibold text-[#6B5091]">{completed}</p>
          <p className="mt-1 text-[11px] text-[#8A8072]">Completed</p>
        </div>
      </div>

      <section className="mt-5 min-w-0 overflow-hidden rounded-2xl border border-[hsl(38_18%_88%)] bg-white">
        {campaigns.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-3 px-6 py-16 text-center">
            <Megaphone className="h-8 w-8 text-[#8A8072]" strokeWidth={1.5} />
            <p className="text-sm text-[#8A8072]">No campaigns yet — use &ldquo;Create Campaign&rdquo; to prepare the first one.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="whitespace-nowrap border-b border-[hsl(38_18%_92%)] text-left text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[#857B6C]">
                  <th className="px-4 py-3">Campaign</th>
                  <th className="px-4 py-3">Channel</th>
                  <th className="px-4 py-3">Audience</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Created</th>
                </tr>
              </thead>
              <tbody>
                {campaigns.map((c) => (
                  <tr key={c.id} className="border-b border-[hsl(38_18%_94%)] last:border-0 hover:bg-[hsl(38_30%_97%)]">
                    <td className="px-4 py-3">
                      <Link href={`/admin/broadcasts/${c.id}`} className="font-medium text-[#2A2A2A] hover:underline">
                        {c.name}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-[12px] text-[#4A4235] capitalize">{c.channel}</td>
                    <td className="px-4 py-3 text-[12px] text-[#4A4235]">{c.audienceSegmentKey.replace(/_/g, " ")}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-medium ${STATUS_PILL[c.status]}`}>
                        {c.status.replace(/_/g, " ")}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-[11px] text-[#8A8072]">{DATE_SHORT.format(new Date(c.createdAt))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
