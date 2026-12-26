/**
 * Quick Replies — persistence (Milestone 3, spec Module Six). Placeholder
 * rendering + category labels live in quick-reply-render.ts (pure,
 * client-safe) — this file is the DB-touching half.
 */
import { asc, eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import * as schema from "@/db/schema";
import { QueryError } from "./errors";
import type { QuickReplyCategory } from "./quick-reply-render";

export async function listSavedReplies(category?: QuickReplyCategory) {
  const db = getDb();
  return db.query.savedReplies.findMany({
    where: category ? eq(schema.savedReplies.category, category) : undefined,
    orderBy: [asc(schema.savedReplies.title)],
  });
}

export async function createSavedReply(input: { category: QuickReplyCategory; title: string; body: string }) {
  const db = getDb();
  const [row] = await db.insert(schema.savedReplies).values(input).returning();
  return row;
}

export async function updateSavedReply(
  id: string,
  input: { category?: QuickReplyCategory; title?: string; body?: string },
): Promise<void> {
  const db = getDb();
  const existing = await db.query.savedReplies.findFirst({ where: eq(schema.savedReplies.id, id) });
  if (!existing) throw new QueryError("REPLY_NOT_FOUND", `Saved reply ${id} not found`);
  await db
    .update(schema.savedReplies)
    .set({ ...input, updatedAt: new Date() })
    .where(eq(schema.savedReplies.id, id));
}

export async function deleteSavedReply(id: string): Promise<void> {
  const db = getDb();
  await db.delete(schema.savedReplies).where(eq(schema.savedReplies.id, id));
}
