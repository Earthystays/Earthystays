import { listSavedReplies } from "@/lib/queries/quick-replies";
import { QuickRepliesEditor } from "./editor";

export const dynamic = "force-dynamic";
export const metadata = { title: "Quick Replies · Settings · Admin" };

export default async function QuickRepliesSettingsPage() {
  const replies = await listSavedReplies();

  return (
    <div>
      <header>
        <h1 className="admin-page-title">Quick Replies</h1>
        <p className="admin-subtitle mt-3">Reusable snippets staff can insert into a conversation entry, with guest/stay details filled in automatically.</p>
      </header>

      <section className="mt-8 rounded-2xl border border-[hsl(38_18%_88%)] bg-white p-6">
        <QuickRepliesEditor initial={replies} />
      </section>
    </div>
  );
}
