import { randomUUID } from "crypto";
import { and, desc, eq } from "drizzle-orm";
import { withTenant } from "../db/tenant";
import { attachments, patients, practiceSettings } from "../db/schema";
import { can, type Workspace } from "../access";
import { AppError } from "../errors";
import { writeAudit } from "../audit";
import { detectFile, readPrivateFile, storePrivateFile } from "../files";
import { sha256 } from "../crypto";

export async function listAttachments(workspace: Workspace, patientId: string) {
  if (!can(workspace, "history.read") && !can(workspace, "history.download")) {
    throw new AppError("errors.forbidden", 403);
  }
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    return db
      .select()
      .from(attachments)
      .where(and(eq(attachments.practiceId, workspace.practiceId), eq(attachments.patientId, patientId)))
      .orderBy(desc(attachments.createdAt));
  });
}

export async function uploadAttachment(workspace: Workspace, patientId: string, file: { name: string; bytes: Buffer }) {
  if (!can(workspace, "history.upload")) throw new AppError("errors.forbidden", 403);
  const detected = detectFile(file.bytes);
  if (!detected) throw new AppError("attachment.mismatch");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const patient = await db
      .select({ id: patients.id })
      .from(patients)
      .where(and(eq(patients.practiceId, workspace.practiceId), eq(patients.id, patientId)))
      .limit(1);
    if (!patient[0]) throw new AppError("errors.notFound", 404);
    const settings = await db
      .select()
      .from(practiceSettings)
      .where(eq(practiceSettings.practiceId, workspace.practiceId))
      .limit(1);
    const limit = settings[0]?.fileSizeLimit ?? 5_000_000;
    if (file.bytes.length > limit) throw new AppError("attachment.tooLarge");
    const id = randomUUID();
    const blobPath = `${workspace.practiceId}/${patientId}/${id}.${detected.extension}`;
    await storePrivateFile(blobPath, file.bytes, detected.contentType);
    const inserted = await db
      .insert(attachments)
      .values({
        id,
        practiceId: workspace.practiceId,
        patientId,
        originalName: file.name.slice(0, 180),
        blobPath,
        contentType: detected.contentType,
        sizeBytes: file.bytes.length,
        checksum: sha256(file.bytes),
        uploaderId: workspace.user.id,
        status: "pending",
      })
      .returning();
    await writeAudit(db, {
      practiceId: workspace.practiceId,
      actorId: workspace.user.id,
      action: "attachment.upload",
      targetType: "attachment",
      targetId: id,
      outcome: "success",
    });
    return inserted[0];
  });
}

export async function setAttachmentStatus(workspace: Workspace, attachmentId: string, status: "cleared" | "rejected") {
  if (!can(workspace, "history.upload")) throw new AppError("errors.forbidden", 403);
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const updated = await db
      .update(attachments)
      .set({ status })
      .where(and(eq(attachments.practiceId, workspace.practiceId), eq(attachments.id, attachmentId)))
      .returning();
    if (!updated[0]) throw new AppError("errors.notFound", 404);
    await writeAudit(db, {
      practiceId: workspace.practiceId,
      actorId: workspace.user.id,
      action: "attachment.clear",
      targetType: "attachment",
      targetId: attachmentId,
      outcome: "success",
      reason: status,
    });
    return updated[0];
  });
}

export async function downloadAttachment(workspace: Workspace, attachmentId: string) {
  if (!can(workspace, "history.download")) throw new AppError("errors.forbidden", 403);
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const rows = await db
      .select()
      .from(attachments)
      .where(and(eq(attachments.practiceId, workspace.practiceId), eq(attachments.id, attachmentId)))
      .limit(1);
    const row = rows[0];
    if (!row) throw new AppError("errors.notFound", 404);
    if (row.status !== "cleared") throw new AppError("attachment.blocked", 403);
    const bytes = await readPrivateFile(row.blobPath);
    if (!bytes) throw new AppError("errors.notFound", 404);
    await writeAudit(db, {
      practiceId: workspace.practiceId,
      actorId: workspace.user.id,
      action: "attachment.download",
      targetType: "attachment",
      targetId: attachmentId,
      outcome: "success",
    });
    return { row, bytes };
  });
}
