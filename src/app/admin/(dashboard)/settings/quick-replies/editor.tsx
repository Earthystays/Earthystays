"use client";

import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { Plus, Trash2, Pencil } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { QUICK_REPLY_CATEGORY_LABEL, type QuickReplyCategory } from "@/lib/queries/quick-reply-render";
import { createSavedReplyAction, updateSavedReplyAction, deleteSavedReplyAction } from "./actions";
import type { SavedReplyRow } from "@/db/schema";

const CATEGORIES = Object.keys(QUICK_REPLY_CATEGORY_LABEL) as QuickReplyCategory[];
const PLACEHOLDER_HINT =
  "Available placeholders: {guest_name} {check_in} {check_out} {property_name} {price} {number_of_guests}";

export function QuickRepliesEditor({ initial }: { initial: SavedReplyRow[] }) {
  const [pending, start] = useTransition();
  const [category, setCategory] = useState<QuickReplyCategory>("greetings");
  const titleRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const [filter, setFilter] = useState<QuickReplyCategory | "all">("all");
  const [editingId, setEditingId] = useState<string | null>(null);

  function add() {
    const title = titleRef.current?.value.trim();
    const body = bodyRef.current?.value.trim();
    if (!title || !body) {
      toast.error("Title and body are required");
      return;
    }
    start(async () => {
      const res = await createSavedReplyAction({ category, title, body });
      if (!res.ok) {
        toast.error(res.error ?? "Could not add");
        return;
      }
      toast.success("Quick reply added");
      if (titleRef.current) titleRef.current.value = "";
      if (bodyRef.current) bodyRef.current.value = "";
    });
  }

  function remove(id: string) {
    start(async () => {
      const res = await deleteSavedReplyAction(id);
      if (!res.ok) toast.error(res.error ?? "Could not delete");
      else toast.success("Deleted");
    });
  }

  const visible = filter === "all" ? initial : initial.filter((r) => r.category === filter);

  return (
    <div>
      <div className="grid gap-2 sm:grid-cols-[160px_1fr]">
        <Select value={category} onValueChange={(v) => v && setCategory(v as QuickReplyCategory)}>
          <SelectTrigger>
            <SelectValue>{(v: QuickReplyCategory) => QUICK_REPLY_CATEGORY_LABEL[v]}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {CATEGORIES.map((c) => (
              <SelectItem key={c} value={c}>
                {QUICK_REPLY_CATEGORY_LABEL[c]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Input ref={titleRef} placeholder="Title (e.g. 'Early check-in')" />
      </div>
      <Textarea ref={bodyRef} rows={3} placeholder="Reply text…" className="mt-2" />
      <p className="mt-1 text-xs text-muted-foreground">{PLACEHOLDER_HINT}</p>
      <Button type="button" onClick={add} disabled={pending} size="sm" className="mt-2">
        <Plus className="h-3.5 w-3.5" /> Add quick reply
      </Button>

      <div className="mt-6 flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => setFilter("all")}
          className={`rounded-full px-2.5 py-1 text-[11px] ${filter === "all" ? "bg-[#2A2A2A] text-white" : "border border-border text-muted-foreground"}`}
        >
          All ({initial.length})
        </button>
        {CATEGORIES.filter((c) => initial.some((r) => r.category === c)).map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setFilter(c)}
            className={`rounded-full px-2.5 py-1 text-[11px] ${filter === c ? "bg-[#2A2A2A] text-white" : "border border-border text-muted-foreground"}`}
          >
            {QUICK_REPLY_CATEGORY_LABEL[c]} ({initial.filter((r) => r.category === c).length})
          </button>
        ))}
      </div>

      <ul className="mt-4 space-y-2">
        {visible.length === 0 && <li className="text-sm text-muted-foreground">No quick replies yet.</li>}
        {visible.map((r) => (
          <ReplyRow
            key={r.id}
            reply={r}
            editing={editingId === r.id}
            onEdit={() => setEditingId(r.id)}
            onCancelEdit={() => setEditingId(null)}
            onDelete={() => remove(r.id)}
            pending={pending}
          />
        ))}
      </ul>
    </div>
  );
}

function ReplyRow({
  reply,
  editing,
  onEdit,
  onCancelEdit,
  onDelete,
  pending,
}: {
  reply: SavedReplyRow;
  editing: boolean;
  onEdit: () => void;
  onCancelEdit: () => void;
  onDelete: () => void;
  pending: boolean;
}) {
  const [, start] = useTransition();
  const titleRef = useRef<HTMLInputElement>(null);
  const bodyRef = useRef<HTMLTextAreaElement>(null);

  function save() {
    const title = titleRef.current?.value.trim();
    const body = bodyRef.current?.value.trim();
    if (!title || !body) {
      toast.error("Title and body are required");
      return;
    }
    start(async () => {
      const res = await updateSavedReplyAction({ id: reply.id, title, body });
      if (!res.ok) {
        toast.error(res.error ?? "Could not save");
        return;
      }
      toast.success("Saved");
      onCancelEdit();
    });
  }

  if (editing) {
    return (
      <li className="rounded-lg border border-border p-3">
        <Input ref={titleRef} defaultValue={reply.title} className="mb-2" />
        <Textarea ref={bodyRef} defaultValue={reply.body} rows={3} />
        <div className="mt-2 flex gap-2">
          <Button type="button" size="sm" onClick={save}>
            Save
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={onCancelEdit}>
            Cancel
          </Button>
        </div>
      </li>
    );
  }

  return (
    <li className="flex items-start justify-between gap-3 rounded-lg border border-border p-3">
      <div className="min-w-0">
        <p className="text-sm font-medium">
          {reply.title} <span className="text-xs font-normal text-muted-foreground">({QUICK_REPLY_CATEGORY_LABEL[reply.category]})</span>
        </p>
        <p className="mt-0.5 whitespace-pre-wrap text-xs text-muted-foreground">{reply.body}</p>
      </div>
      <div className="flex shrink-0 gap-1">
        <button type="button" onClick={onEdit} disabled={pending} aria-label="Edit" className="rounded p-1.5 text-muted-foreground hover:bg-muted">
          <Pencil className="h-3.5 w-3.5" />
        </button>
        <button type="button" onClick={onDelete} disabled={pending} aria-label="Delete" className="rounded p-1.5 text-muted-foreground hover:bg-muted">
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </li>
  );
}
