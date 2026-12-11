import { and, desc, eq, gte, lte, ne } from "drizzle-orm";
import { withTenant } from "../db/tenant";
import { appointmentStatusHistory, appointments, memberships, patients, user } from "../db/schema";
import { can, type Workspace } from "../access";
import { AppError } from "../errors";
import { writeAudit } from "../audit";
import type { Permission } from "../permissions";

function assertGrant(workspace: Workspace, permission: Permission) {
  if (!can(workspace, permission)) throw new AppError("errors.forbidden", 403);
}

export type AppointmentInput = {
  patientId: string;
  practitionerId?: string;
  startsAt: string;
  endsAt: string;
  type: string;
  reason?: string;
  notes?: string;
  overlapOverride?: boolean;
  status?: string;
};

export async function listAppointments(
  workspace: Workspace,
  filters: { from?: string; to?: string; status?: string; practitionerId?: string; patientId?: string },
) {
  assertGrant(workspace, "appointments.read");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const clauses = [eq(appointments.practiceId, workspace.practiceId)];
    if (filters.status) clauses.push(eq(appointments.status, filters.status));
    if (filters.practitionerId) clauses.push(eq(appointments.practitionerId, filters.practitionerId));
    if (filters.patientId) clauses.push(eq(appointments.patientId, filters.patientId));
    if (filters.from) clauses.push(gte(appointments.startsAt, new Date(filters.from)));
    if (filters.to) clauses.push(lte(appointments.startsAt, new Date(filters.to)));
    const rows = await db
      .select({
        id: appointments.id,
        patientId: appointments.patientId,
        practitionerId: appointments.practitionerId,
        startsAt: appointments.startsAt,
        endsAt: appointments.endsAt,
        type: appointments.type,
        status: appointments.status,
        reason: appointments.reason,
        notes: appointments.notes,
        version: appointments.version,
        fileId: patients.fileId,
        firstName: patients.firstName,
        surname: patients.surname,
      })
      .from(appointments)
      .innerJoin(patients, and(eq(patients.id, appointments.patientId), eq(patients.practiceId, appointments.practiceId)))
      .where(and(...clauses))
      .orderBy(appointments.startsAt);
    return rows;
  });
}

async function findOverlap(
  db: import("../db/client").Database,
  workspace: Workspace,
  input: AppointmentInput,
  ignoreId?: string,
) {
  const start = new Date(input.startsAt);
  const end = new Date(input.endsAt);
  const rows = await db
    .select()
    .from(appointments)
    .where(and(eq(appointments.practiceId, workspace.practiceId), ne(appointments.status, "cancelled")));
  return rows.some((row) => {
    if (ignoreId && row.id === ignoreId) return false;
    const samePractitioner = input.practitionerId && row.practitionerId === input.practitionerId;
    const samePatient = row.patientId === input.patientId;
    if (!samePractitioner && !samePatient) return false;
    return row.startsAt < end && row.endsAt > start;
  });
}

export async function createAppointment(workspace: Workspace, input: AppointmentInput) {
  assertGrant(workspace, "appointments.create");
  if (!input.patientId || !input.startsAt || !input.endsAt) throw new AppError("common.required");
  const start = new Date(input.startsAt);
  const end = new Date(input.endsAt);
  if (!(end > start)) throw new AppError("common.validation");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const patient = await db
      .select({ id: patients.id })
      .from(patients)
      .where(and(eq(patients.practiceId, workspace.practiceId), eq(patients.id, input.patientId)))
      .limit(1);
    if (!patient[0]) throw new AppError("errors.notFound", 404);
    const overlap = await findOverlap(db, workspace, input);
    if (overlap && !input.overlapOverride) throw new AppError("schedule.overlap");
    const status = input.status === "draft" ? "draft" : "booked";
    const inserted = await db
      .insert(appointments)
      .values({
        practiceId: workspace.practiceId,
        patientId: input.patientId,
        practitionerId: input.practitionerId || null,
        startsAt: start,
        endsAt: end,
        type: input.type || "treatment",
        status,
        reason: input.reason ?? "",
        notes: input.notes ?? "",
        overlapOverride: Boolean(input.overlapOverride),
        createdBy: workspace.user.id,
      })
      .returning();
    await db.insert(appointmentStatusHistory).values({
      practiceId: workspace.practiceId,
      appointmentId: inserted[0].id,
      fromStatus: null,
      toStatus: status,
      actorId: workspace.user.id,
    });
    await writeAudit(db, {
      practiceId: workspace.practiceId,
      actorId: workspace.user.id,
      action: "appointment.create",
      targetType: "appointment",
      targetId: inserted[0].id,
      outcome: "success",
    });
    return inserted[0];
  });
}

export async function updateAppointment(workspace: Workspace, id: string, input: AppointmentInput & { version: number }) {
  assertGrant(workspace, "appointments.edit");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const rows = await db
      .select()
      .from(appointments)
      .where(and(eq(appointments.practiceId, workspace.practiceId), eq(appointments.id, id)))
      .limit(1);
    const current = rows[0];
    if (!current) throw new AppError("errors.notFound", 404);
    if (current.version !== input.version) throw new AppError("common.conflict", 409);
    const overlap = await findOverlap(db, workspace, { ...input, patientId: input.patientId || current.patientId }, id);
    if (overlap && !input.overlapOverride) throw new AppError("schedule.overlap");
    const updated = await db
      .update(appointments)
      .set({
        patientId: input.patientId || current.patientId,
        practitionerId: input.practitionerId || null,
        startsAt: new Date(input.startsAt),
        endsAt: new Date(input.endsAt),
        type: input.type || current.type,
        reason: input.reason ?? current.reason,
        notes: input.notes ?? current.notes,
        overlapOverride: Boolean(input.overlapOverride),
        version: current.version + 1,
        updatedAt: new Date(),
      })
      .where(and(eq(appointments.id, id), eq(appointments.version, input.version)))
      .returning();
    if (!updated[0]) throw new AppError("common.conflict", 409);
    await writeAudit(db, {
      practiceId: workspace.practiceId,
      actorId: workspace.user.id,
      action: "appointment.edit",
      targetType: "appointment",
      targetId: id,
      outcome: "success",
    });
    return updated[0];
  });
}

export async function changeAppointmentStatus(workspace: Workspace, id: string, status: string, reason?: string) {
  if (status === "cancelled") assertGrant(workspace, "appointments.cancel");
  else assertGrant(workspace, "appointments.edit");
  if (!["booked", "attended", "cancelled", "did_not_attend"].includes(status)) throw new AppError("common.validation");
  if (status === "cancelled" && !reason?.trim()) throw new AppError("common.required");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const rows = await db
      .select()
      .from(appointments)
      .where(and(eq(appointments.practiceId, workspace.practiceId), eq(appointments.id, id)))
      .limit(1);
    const current = rows[0];
    if (!current) throw new AppError("errors.notFound", 404);
    await db
      .update(appointments)
      .set({ status, version: current.version + 1, updatedAt: new Date() })
      .where(eq(appointments.id, id));
    await db.insert(appointmentStatusHistory).values({
      practiceId: workspace.practiceId,
      appointmentId: id,
      fromStatus: current.status,
      toStatus: status,
      actorId: workspace.user.id,
    });
    await writeAudit(db, {
      practiceId: workspace.practiceId,
      actorId: workspace.user.id,
      action: status === "cancelled" ? "appointment.cancel" : "appointment.status",
      targetType: "appointment",
      targetId: id,
      outcome: "success",
      reason: reason ?? null,
    });
    return { ...current, status };
  });
}

export async function deleteAppointmentDraft(workspace: Workspace, id: string) {
  assertGrant(workspace, "appointments.delete_draft");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const rows = await db
      .select()
      .from(appointments)
      .where(and(eq(appointments.practiceId, workspace.practiceId), eq(appointments.id, id), eq(appointments.status, "draft")))
      .limit(1);
    if (!rows[0]) throw new AppError("errors.notFound", 404);
    await db.delete(appointmentStatusHistory).where(eq(appointmentStatusHistory.appointmentId, id));
    await db.delete(appointments).where(eq(appointments.id, id));
    await writeAudit(db, {
      practiceId: workspace.practiceId,
      actorId: workspace.user.id,
      action: "appointment.delete",
      targetType: "appointment",
      targetId: id,
      outcome: "success",
    });
  });
}

export async function appointmentHistory(workspace: Workspace, id: string) {
  assertGrant(workspace, "appointments.read");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    return db
      .select()
      .from(appointmentStatusHistory)
      .where(and(eq(appointmentStatusHistory.practiceId, workspace.practiceId), eq(appointmentStatusHistory.appointmentId, id)))
      .orderBy(desc(appointmentStatusHistory.createdAt));
  });
}

export async function listPractitioners(workspace: Workspace) {
  assertGrant(workspace, "appointments.read");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const rows = await db
      .select({ id: user.id, name: user.name })
      .from(memberships)
      .innerJoin(user, eq(user.id, memberships.userId))
      .where(and(eq(memberships.practiceId, workspace.practiceId), eq(memberships.status, "active")));
    return rows;
  });
}

export async function getAppointment(workspace: Workspace, id: string) {
  assertGrant(workspace, "appointments.read");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const rows = await db
      .select()
      .from(appointments)
      .where(and(eq(appointments.practiceId, workspace.practiceId), eq(appointments.id, id)))
      .limit(1);
    if (!rows[0]) throw new AppError("errors.notFound", 404);
    return rows[0];
  });
}
