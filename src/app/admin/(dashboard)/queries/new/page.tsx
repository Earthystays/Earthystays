import { listStaff, listCommunicationAccounts } from "@/lib/queries/service";
import { AddEnquiryForm } from "./form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Add Enquiry · Admin" };

export default async function NewQueryPage() {
  const [staffList, accounts] = await Promise.all([listStaff(), listCommunicationAccounts()]);

  return (
    <div className="mx-auto max-w-2xl">
      <header>
        <h1 className="admin-page-title">Add Enquiry</h1>
        <p className="admin-subtitle mt-3">Log a new WhatsApp, Instagram, phone, or walk-in enquiry.</p>
      </header>

      <div className="mt-6 rounded-2xl border border-[hsl(38_18%_88%)] bg-white p-6">
        <AddEnquiryForm
          staff={staffList.filter((s) => s.isActive).map((s) => ({ id: s.id, name: s.name }))}
          accounts={accounts
            .filter((a) => a.isActive)
            .map((a) => ({ id: a.id, name: a.name, kind: a.kind }))}
        />
      </div>
    </div>
  );
}
