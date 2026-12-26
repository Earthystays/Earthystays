import { listStaff, listCommunicationAccounts } from "@/lib/queries/service";
import { StaffEditor } from "./staff-editor";
import { AccountsEditor } from "./accounts-editor";

export const dynamic = "force-dynamic";
export const metadata = { title: "Query Management · Settings · Admin" };

export default async function QueryManagementSettingsPage() {
  const [staffList, accounts] = await Promise.all([listStaff(), listCommunicationAccounts()]);

  return (
    <div>
      <header>
        <h1 className="admin-page-title">Query Management</h1>
        <p className="admin-subtitle mt-3">Staff assignable to enquiries, and the WhatsApp/Instagram accounts they come in on.</p>
      </header>

      <section className="mt-8 rounded-2xl border border-[hsl(38_18%_88%)] bg-white p-6">
        <h2 className="font-display text-lg">Staff</h2>
        <p className="mt-1 text-sm text-muted-foreground">Who enquiries can be assigned to. Not a login — admin access stays the shared password.</p>
        <div className="mt-4">
          <StaffEditor initial={staffList} />
        </div>
      </section>

      <section className="mt-6 rounded-2xl border border-[hsl(38_18%_88%)] bg-white p-6">
        <h2 className="font-display text-lg">WhatsApp &amp; Instagram accounts</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Enquiries are logged manually against one of these — there is no live chat sync.
        </p>
        <div className="mt-4">
          <AccountsEditor initial={accounts} staff={staffList} />
        </div>
      </section>
    </div>
  );
}
