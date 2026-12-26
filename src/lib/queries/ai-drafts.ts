/**
 * AI Reply Assistant — draft persistence (Milestone 3, spec Module Five).
 *
 * Prompt building lives in ai-prompt.ts (pure, client-safe). This file is the
 * DB-touching half: every draft must pass through APPROVED before it's
 * usable, and the original draftText is never overwritten by an edit
 * (editedText is a separate column) — see src/db/schema/ai-drafts.ts.
 */
import { eq, desc } from "drizzle-orm";
import { getDb } from "@/db/client";
import * as schema from "@/db/schema";
import { QueryError } from "./errors";
import type { AiPromptTemplate } from "./ai-prompt";

export async function createAiDraft(input: {
  leadId: string;
  template: AiPromptTemplate;
  promptText: string;
  draftText?: string;
  createdByStaffId?: string;
}) {
  const db = getDb();
  const [row] = await db
    .insert(schema.aiDrafts)
    .values({
      leadId: input.leadId,
      template: input.template,
      promptText: input.promptText,
      draftText: input.draftText,
      createdByStaffId: input.createdByStaffId,
    })
    .returning();
  return row;
}

export async function listAiDrafts(leadId: string) {
  const db = getDb();
  return db.query.aiDrafts.findMany({
    where: eq(schema.aiDrafts.leadId, leadId),
    orderBy: [desc(schema.aiDrafts.createdAt)],
  });
}

export async function getAiDraft(id: string) {
  const db = getDb();
  return db.query.aiDrafts.findFirst({ where: eq(schema.aiDrafts.id, id) });
}

type AiDraftStatus = (typeof schema.aiDraftStatus.enumValues)[number];

/** Updates status (and, for an edit, editedText — never draftText itself). */
export async function updateAiDraftStatus(
  id: string,
  status: AiDraftStatus,
  editedText?: string,
): Promise<void> {
  const db = getDb();
  const draft = await db.query.aiDrafts.findFirst({ where: eq(schema.aiDrafts.id, id) });
  if (!draft) throw new QueryError("DRAFT_NOT_FOUND", `Draft ${id} not found`);
  await db
    .update(schema.aiDrafts)
    .set({ status, editedText: editedText ?? draft.editedText, updatedAt: new Date() })
    .where(eq(schema.aiDrafts.id, id));
}
