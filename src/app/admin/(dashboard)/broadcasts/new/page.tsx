import { listCommunicationAccounts } from "@/lib/queries/service";
import { NewCampaignForm } from "./form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Create Campaign · Admin" };

export default async function NewCampaignPage() {
  const accounts = await listCommunicationAccounts();

  return (
    <div className="mx-auto max-w-2xl">
      <header>
        <h1 className="admin-page-title">Create Campaign</h1>
        <p className="admin-subtitle mt-3">Prepared for manual sending via the official WhatsApp Business app or Instagram — nothing is sent automatically.</p>
      </header>

      <div className="mt-6 rounded-2xl border border-[hsl(38_18%_88%)] bg-white p-6">
        <NewCampaignForm
          accounts={accounts
            .filter((a) => a.isActive)
            .map((a) => ({ id: a.id, name: a.name, kind: a.kind }))}
        />
      </div>
    </div>
  );
}
