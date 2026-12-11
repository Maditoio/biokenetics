import { and, asc, desc, eq } from "drizzle-orm";
import { withTenant } from "../db/tenant";
import {
  appointments,
  assessments,
  clinicalAmendments,
  discharges,
  exerciseProgrammes,
  medicalHistories,
  patients,
  programmeItems,
  programmeVersions,
  reassessments,
  soapNotes,
  treatmentSessions,
} from "../db/schema";
import { zonedDate } from "../timezone";
import { can, type Workspace } from "../access";
import { AppError } from "../errors";
import { writeAudit } from "../audit";
import type { Permission } from "../permissions";

function assertGrant(workspace: Workspace, permission: Permission) {
  if (!can(workspace, permission)) throw new AppError("errors.forbidden", 403);
}

async function requirePatient(db: import("../db/client").Database, practiceId: string, patientId: string) {
  const rows = await db
    .select({ id: patients.id })
    .from(patients)
    .where(and(eq(patients.practiceId, practiceId), eq(patients.id, patientId)))
    .limit(1);
  if (!rows[0]) throw new AppError("errors.notFound", 404);
}

export async function listHistory(workspace: Workspace, patientId: string) {
  assertGrant(workspace, "history.read");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    await requirePatient(db, workspace.practiceId, patientId);
    return db
      .select()
      .from(medicalHistories)
      .where(and(eq(medicalHistories.practiceId, workspace.practiceId), eq(medicalHistories.patientId, patientId)))
      .orderBy(desc(medicalHistories.versionNumber));
  });
}

export async function saveHistory(workspace: Workspace, patientId: string, payload: Record<string, string>) {
  assertGrant(workspace, "history.create");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    await requirePatient(db, workspace.practiceId, patientId);
    const latest = await db
      .select({ versionNumber: medicalHistories.versionNumber })
      .from(medicalHistories)
      .where(and(eq(medicalHistories.practiceId, workspace.practiceId), eq(medicalHistories.patientId, patientId)))
      .orderBy(desc(medicalHistories.versionNumber))
      .limit(1);
    const versionNumber = (latest[0]?.versionNumber ?? 0) + 1;
    const inserted = await db
      .insert(medicalHistories)
      .values({
        practiceId: workspace.practiceId,
        patientId,
        versionNumber,
        payload,
        status: "signed",
        authorId: workspace.user.id,
      })
      .returning();
    await writeAudit(db, {
      practiceId: workspace.practiceId,
      actorId: workspace.user.id,
      action: "history.create",
      targetType: "medical_history",
      targetId: inserted[0].id,
      outcome: "success",
    });
    return inserted[0];
  });
}

export async function listAssessments(workspace: Workspace, patientId: string) {
  assertGrant(workspace, "care.read");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    await requirePatient(db, workspace.practiceId, patientId);
    return db
      .select()
      .from(assessments)
      .where(and(eq(assessments.practiceId, workspace.practiceId), eq(assessments.patientId, patientId)))
      .orderBy(desc(assessments.careDate));
  });
}

export async function createAssessment(
  workspace: Workspace,
  patientId: string,
  careDate: string,
  payload: Record<string, unknown>,
) {
  assertGrant(workspace, "care.create");
  if (!careDate) throw new AppError("common.required");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    await requirePatient(db, workspace.practiceId, patientId);
    const inserted = await db
      .insert(assessments)
      .values({
        practiceId: workspace.practiceId,
        patientId,
        careDate,
        payload,
        authorId: workspace.user.id,
      })
      .returning();
    await writeAudit(db, {
      practiceId: workspace.practiceId,
      actorId: workspace.user.id,
      action: "assessment.create",
      targetType: "assessment",
      targetId: inserted[0].id,
      outcome: "success",
    });
    return inserted[0];
  });
}

export async function updateAssessment(
  workspace: Workspace,
  patientId: string,
  id: string,
  payload: Record<string, unknown>,
  version: number,
) {
  assertGrant(workspace, "care.edit_draft");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const rows = await db
      .select()
      .from(assessments)
      .where(and(eq(assessments.practiceId, workspace.practiceId), eq(assessments.patientId, patientId), eq(assessments.id, id)))
      .limit(1);
    const current = rows[0];
    if (!current) throw new AppError("errors.notFound", 404);
    if (current.status !== "draft") throw new AppError("errors.forbidden", 403);
    if (current.version !== version) throw new AppError("common.conflict", 409);
    const updated = await db
      .update(assessments)
      .set({ payload, version: current.version + 1, updatedAt: new Date() })
      .where(and(eq(assessments.id, id), eq(assessments.version, version)))
      .returning();
    if (!updated[0]) throw new AppError("common.conflict", 409);
    await writeAudit(db, {
      practiceId: workspace.practiceId,
      actorId: workspace.user.id,
      action: "assessment.edit",
      targetType: "assessment",
      targetId: id,
      outcome: "success",
    });
    return updated[0];
  });
}

export async function signAssessment(workspace: Workspace, patientId: string, id: string) {
  assertGrant(workspace, "care.sign");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const updated = await db
      .update(assessments)
      .set({ status: "signed", signedAt: new Date(), signedBy: workspace.user.id, updatedAt: new Date() })
      .where(
        and(
          eq(assessments.practiceId, workspace.practiceId),
          eq(assessments.patientId, patientId),
          eq(assessments.id, id),
          eq(assessments.status, "draft"),
        ),
      )
      .returning();
    if (!updated[0]) throw new AppError("errors.notFound", 404);
    await writeAudit(db, {
      practiceId: workspace.practiceId,
      actorId: workspace.user.id,
      action: "assessment.sign",
      targetType: "assessment",
      targetId: id,
      outcome: "success",
    });
    return updated[0];
  });
}

export async function amendAssessment(
  workspace: Workspace,
  patientId: string,
  id: string,
  payload: Record<string, unknown>,
  reason: string,
) {
  assertGrant(workspace, "care.amend");
  if (!reason.trim()) throw new AppError("common.required");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const rows = await db
      .select()
      .from(assessments)
      .where(and(eq(assessments.practiceId, workspace.practiceId), eq(assessments.patientId, patientId), eq(assessments.id, id)))
      .limit(1);
    const current = rows[0];
    if (!current || current.status !== "signed") throw new AppError("errors.notFound", 404);
    await db.insert(clinicalAmendments).values({
      practiceId: workspace.practiceId,
      patientId,
      recordType: "assessment",
      recordId: id,
      authorId: workspace.user.id,
      reason: reason.trim(),
      priorPayload: current.payload,
    });
    const updated = await db
      .update(assessments)
      .set({ payload, version: current.version + 1, updatedAt: new Date() })
      .where(eq(assessments.id, id))
      .returning();
    await writeAudit(db, {
      practiceId: workspace.practiceId,
      actorId: workspace.user.id,
      action: "assessment.amend",
      targetType: "assessment",
      targetId: id,
      outcome: "success",
      reason: reason.trim(),
    });
    return updated[0];
  });
}

export async function deleteAssessmentDraft(workspace: Workspace, patientId: string, id: string) {
  assertGrant(workspace, "care.delete_draft");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const deleted = await db
      .delete(assessments)
      .where(
        and(
          eq(assessments.practiceId, workspace.practiceId),
          eq(assessments.patientId, patientId),
          eq(assessments.id, id),
          eq(assessments.status, "draft"),
        ),
      )
      .returning();
    if (!deleted[0]) throw new AppError("errors.notFound", 404);
    await writeAudit(db, {
      practiceId: workspace.practiceId,
      actorId: workspace.user.id,
      action: "assessment.delete",
      targetType: "assessment",
      targetId: id,
      outcome: "success",
    });
  });
}

export async function listAmendments(workspace: Workspace, patientId: string, recordType: string, recordId: string) {
  assertGrant(workspace, "care.read");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    return db
      .select()
      .from(clinicalAmendments)
      .where(
        and(
          eq(clinicalAmendments.practiceId, workspace.practiceId),
          eq(clinicalAmendments.patientId, patientId),
          eq(clinicalAmendments.recordType, recordType),
          eq(clinicalAmendments.recordId, recordId),
        ),
      )
      .orderBy(desc(clinicalAmendments.createdAt));
  });
}

export async function listSoap(workspace: Workspace, patientId: string) {
  assertGrant(workspace, "care.read");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    await requirePatient(db, workspace.practiceId, patientId);
    return db
      .select()
      .from(soapNotes)
      .where(and(eq(soapNotes.practiceId, workspace.practiceId), eq(soapNotes.patientId, patientId)))
      .orderBy(desc(soapNotes.careDate));
  });
}

export async function createSoap(
  workspace: Workspace,
  patientId: string,
  input: {
    careDate: string;
    subjective: string;
    objective: string;
    assessment: string;
    plan: string;
    assessmentId?: string;
    sessionId?: string;
    reassessmentId?: string;
  },
) {
  assertGrant(workspace, "care.create");
  if (!input.careDate) throw new AppError("common.required");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    await requirePatient(db, workspace.practiceId, patientId);
    if (input.assessmentId) {
      const linked = await db
        .select({ id: assessments.id })
        .from(assessments)
        .where(
          and(
            eq(assessments.practiceId, workspace.practiceId),
            eq(assessments.patientId, patientId),
            eq(assessments.id, input.assessmentId),
          ),
        )
        .limit(1);
      if (!linked[0]) throw new AppError("errors.notFound", 404);
    }
    if (input.sessionId) {
      const linked = await db
        .select({ id: treatmentSessions.id })
        .from(treatmentSessions)
        .where(
          and(
            eq(treatmentSessions.practiceId, workspace.practiceId),
            eq(treatmentSessions.patientId, patientId),
            eq(treatmentSessions.id, input.sessionId),
          ),
        )
        .limit(1);
      if (!linked[0]) throw new AppError("errors.notFound", 404);
    }
    if (input.reassessmentId) {
      const linked = await db
        .select({ id: reassessments.id })
        .from(reassessments)
        .where(
          and(
            eq(reassessments.practiceId, workspace.practiceId),
            eq(reassessments.patientId, patientId),
            eq(reassessments.id, input.reassessmentId),
          ),
        )
        .limit(1);
      if (!linked[0]) throw new AppError("errors.notFound", 404);
    }
    const inserted = await db
      .insert(soapNotes)
      .values({
        practiceId: workspace.practiceId,
        patientId,
        careDate: input.careDate,
        subjective: input.subjective,
        objective: input.objective,
        assessment: input.assessment,
        plan: input.plan,
        assessmentId: input.assessmentId || null,
        sessionId: input.sessionId || null,
        reassessmentId: input.reassessmentId || null,
        authorId: workspace.user.id,
      })
      .returning();
    await writeAudit(db, {
      practiceId: workspace.practiceId,
      actorId: workspace.user.id,
      action: "soap.create",
      targetType: "soap_note",
      targetId: inserted[0].id,
      outcome: "success",
    });
    return inserted[0];
  });
}

export async function updateSoap(
  workspace: Workspace,
  patientId: string,
  id: string,
  input: { subjective: string; objective: string; assessment: string; plan: string; version: number },
) {
  assertGrant(workspace, "care.edit_draft");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const rows = await db
      .select()
      .from(soapNotes)
      .where(and(eq(soapNotes.practiceId, workspace.practiceId), eq(soapNotes.patientId, patientId), eq(soapNotes.id, id)))
      .limit(1);
    const current = rows[0];
    if (!current) throw new AppError("errors.notFound", 404);
    if (current.status !== "draft") throw new AppError("errors.forbidden", 403);
    if (current.version !== input.version) throw new AppError("common.conflict", 409);
    const updated = await db
      .update(soapNotes)
      .set({
        subjective: input.subjective,
        objective: input.objective,
        assessment: input.assessment,
        plan: input.plan,
        version: current.version + 1,
        updatedAt: new Date(),
      })
      .where(and(eq(soapNotes.id, id), eq(soapNotes.version, input.version)))
      .returning();
    if (!updated[0]) throw new AppError("common.conflict", 409);
    await writeAudit(db, {
      practiceId: workspace.practiceId,
      actorId: workspace.user.id,
      action: "soap.edit",
      targetType: "soap_note",
      targetId: id,
      outcome: "success",
    });
    return updated[0];
  });
}

export async function signSoap(workspace: Workspace, patientId: string, id: string) {
  assertGrant(workspace, "care.sign");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const updated = await db
      .update(soapNotes)
      .set({ status: "signed", signedAt: new Date(), signedBy: workspace.user.id })
      .where(
        and(
          eq(soapNotes.practiceId, workspace.practiceId),
          eq(soapNotes.patientId, patientId),
          eq(soapNotes.id, id),
          eq(soapNotes.status, "draft"),
        ),
      )
      .returning();
    if (!updated[0]) throw new AppError("errors.notFound", 404);
    await writeAudit(db, {
      practiceId: workspace.practiceId,
      actorId: workspace.user.id,
      action: "soap.sign",
      targetType: "soap_note",
      targetId: id,
      outcome: "success",
    });
    return updated[0];
  });
}

export async function amendSoap(
  workspace: Workspace,
  patientId: string,
  id: string,
  input: { subjective: string; objective: string; assessment: string; plan: string; reason: string },
) {
  assertGrant(workspace, "care.amend");
  if (!input.reason.trim()) throw new AppError("common.required");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const rows = await db
      .select()
      .from(soapNotes)
      .where(and(eq(soapNotes.practiceId, workspace.practiceId), eq(soapNotes.patientId, patientId), eq(soapNotes.id, id)))
      .limit(1);
    const current = rows[0];
    if (!current || current.status !== "signed") throw new AppError("errors.notFound", 404);
    await db.insert(clinicalAmendments).values({
      practiceId: workspace.practiceId,
      patientId,
      recordType: "soap",
      recordId: id,
      authorId: workspace.user.id,
      reason: input.reason.trim(),
      priorPayload: {
        subjective: current.subjective,
        objective: current.objective,
        assessment: current.assessment,
        plan: current.plan,
      },
    });
    await db
      .update(soapNotes)
      .set({
        subjective: input.subjective,
        objective: input.objective,
        assessment: input.assessment,
        plan: input.plan,
        version: current.version + 1,
        updatedAt: new Date(),
      })
      .where(eq(soapNotes.id, id));
    await writeAudit(db, {
      practiceId: workspace.practiceId,
      actorId: workspace.user.id,
      action: "soap.amend",
      targetType: "soap_note",
      targetId: id,
      outcome: "success",
      reason: input.reason.trim(),
    });
  });
}

export async function deleteSoapDraft(workspace: Workspace, patientId: string, id: string) {
  assertGrant(workspace, "care.delete_draft");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const deleted = await db
      .delete(soapNotes)
      .where(
        and(
          eq(soapNotes.practiceId, workspace.practiceId),
          eq(soapNotes.patientId, patientId),
          eq(soapNotes.id, id),
          eq(soapNotes.status, "draft"),
        ),
      )
      .returning();
    if (!deleted[0]) throw new AppError("errors.notFound", 404);
    await writeAudit(db, {
      practiceId: workspace.practiceId,
      actorId: workspace.user.id,
      action: "soap.delete",
      targetType: "soap_note",
      targetId: id,
      outcome: "success",
    });
  });
}

export async function listSessions(workspace: Workspace, patientId: string) {
  assertGrant(workspace, "care.read");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    await requirePatient(db, workspace.practiceId, patientId);
    return db
      .select()
      .from(treatmentSessions)
      .where(and(eq(treatmentSessions.practiceId, workspace.practiceId), eq(treatmentSessions.patientId, patientId)))
      .orderBy(desc(treatmentSessions.careDate));
  });
}

export type SessionInput = {
  careDate: string;
  startTime?: string;
  endTime?: string;
  treatedCondition?: string;
  interventions?: string;
  dosage?: string;
  activityKind?: string;
  tolerance?: string;
  painBefore?: string;
  painAfter?: string;
  adverseEvents?: string;
  nextRecommendations?: string;
  appointmentId?: string;
};

export async function createSession(workspace: Workspace, patientId: string, input: SessionInput) {
  assertGrant(workspace, "care.create");
  if (!input.careDate) throw new AppError("common.required");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    await requirePatient(db, workspace.practiceId, patientId);
    const inserted = await db
      .insert(treatmentSessions)
      .values({
        practiceId: workspace.practiceId,
        patientId,
        appointmentId: input.appointmentId || null,
        careDate: input.careDate,
        startTime: input.startTime ?? "",
        endTime: input.endTime ?? "",
        treatedCondition: input.treatedCondition ?? "",
        interventions: input.interventions ?? "",
        dosage: input.dosage ?? "",
        activityKind: input.activityKind === "planned" ? "planned" : "performed",
        tolerance: input.tolerance ?? "",
        painBefore: input.painBefore ?? "",
        painAfter: input.painAfter ?? "",
        adverseEvents: input.adverseEvents ?? "",
        nextRecommendations: input.nextRecommendations ?? "",
        authorId: workspace.user.id,
      })
      .returning();
    await writeAudit(db, {
      practiceId: workspace.practiceId,
      actorId: workspace.user.id,
      action: "session.create",
      targetType: "treatment_session",
      targetId: inserted[0].id,
      outcome: "success",
    });
    return inserted[0];
  });
}

export async function updateSession(workspace: Workspace, patientId: string, id: string, input: SessionInput & { version: number }) {
  assertGrant(workspace, "care.edit_draft");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const rows = await db
      .select()
      .from(treatmentSessions)
      .where(
        and(
          eq(treatmentSessions.practiceId, workspace.practiceId),
          eq(treatmentSessions.patientId, patientId),
          eq(treatmentSessions.id, id),
        ),
      )
      .limit(1);
    const current = rows[0];
    if (!current) throw new AppError("errors.notFound", 404);
    if (current.status !== "draft") throw new AppError("errors.forbidden", 403);
    if (current.version !== input.version) throw new AppError("common.conflict", 409);
    const updated = await db
      .update(treatmentSessions)
      .set({
        careDate: input.careDate || current.careDate,
        startTime: input.startTime ?? current.startTime,
        endTime: input.endTime ?? current.endTime,
        treatedCondition: input.treatedCondition ?? current.treatedCondition,
        interventions: input.interventions ?? current.interventions,
        dosage: input.dosage ?? current.dosage,
        activityKind: input.activityKind ?? current.activityKind,
        tolerance: input.tolerance ?? current.tolerance,
        painBefore: input.painBefore ?? current.painBefore,
        painAfter: input.painAfter ?? current.painAfter,
        adverseEvents: input.adverseEvents ?? current.adverseEvents,
        nextRecommendations: input.nextRecommendations ?? current.nextRecommendations,
        version: current.version + 1,
        updatedAt: new Date(),
      })
      .where(and(eq(treatmentSessions.id, id), eq(treatmentSessions.version, input.version)))
      .returning();
    if (!updated[0]) throw new AppError("common.conflict", 409);
    await writeAudit(db, {
      practiceId: workspace.practiceId,
      actorId: workspace.user.id,
      action: "session.edit",
      targetType: "treatment_session",
      targetId: id,
      outcome: "success",
    });
    return updated[0];
  });
}

export async function signSession(workspace: Workspace, patientId: string, id: string) {
  assertGrant(workspace, "care.sign");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const updated = await db
      .update(treatmentSessions)
      .set({ status: "signed", signedAt: new Date(), signedBy: workspace.user.id })
      .where(
        and(
          eq(treatmentSessions.practiceId, workspace.practiceId),
          eq(treatmentSessions.patientId, patientId),
          eq(treatmentSessions.id, id),
          eq(treatmentSessions.status, "draft"),
        ),
      )
      .returning();
    if (!updated[0]) throw new AppError("errors.notFound", 404);
    await writeAudit(db, {
      practiceId: workspace.practiceId,
      actorId: workspace.user.id,
      action: "session.sign",
      targetType: "treatment_session",
      targetId: id,
      outcome: "success",
    });
    return updated[0];
  });
}

export async function amendSession(
  workspace: Workspace,
  patientId: string,
  id: string,
  input: SessionInput & { reason: string },
) {
  assertGrant(workspace, "care.amend");
  if (!input.reason.trim()) throw new AppError("common.required");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const rows = await db
      .select()
      .from(treatmentSessions)
      .where(
        and(
          eq(treatmentSessions.practiceId, workspace.practiceId),
          eq(treatmentSessions.patientId, patientId),
          eq(treatmentSessions.id, id),
        ),
      )
      .limit(1);
    const current = rows[0];
    if (!current || current.status !== "signed") throw new AppError("errors.notFound", 404);
    await db.insert(clinicalAmendments).values({
      practiceId: workspace.practiceId,
      patientId,
      recordType: "session",
      recordId: id,
      authorId: workspace.user.id,
      reason: input.reason.trim(),
      priorPayload: current,
    });
    await db
      .update(treatmentSessions)
      .set({
        interventions: input.interventions ?? current.interventions,
        dosage: input.dosage ?? current.dosage,
        tolerance: input.tolerance ?? current.tolerance,
        nextRecommendations: input.nextRecommendations ?? current.nextRecommendations,
        version: current.version + 1,
        updatedAt: new Date(),
      })
      .where(eq(treatmentSessions.id, id));
    await writeAudit(db, {
      practiceId: workspace.practiceId,
      actorId: workspace.user.id,
      action: "session.amend",
      targetType: "treatment_session",
      targetId: id,
      outcome: "success",
      reason: input.reason.trim(),
    });
  });
}

export async function deleteSessionDraft(workspace: Workspace, patientId: string, id: string) {
  assertGrant(workspace, "care.delete_draft");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const deleted = await db
      .delete(treatmentSessions)
      .where(
        and(
          eq(treatmentSessions.practiceId, workspace.practiceId),
          eq(treatmentSessions.patientId, patientId),
          eq(treatmentSessions.id, id),
          eq(treatmentSessions.status, "draft"),
        ),
      )
      .returning();
    if (!deleted[0]) throw new AppError("errors.notFound", 404);
    await writeAudit(db, {
      practiceId: workspace.practiceId,
      actorId: workspace.user.id,
      action: "session.delete",
      targetType: "treatment_session",
      targetId: id,
      outcome: "success",
    });
  });
}

export type ProgrammeItemInput = {
  name: string;
  description?: string;
  setsReps?: string;
  frequency?: string;
  resistance?: string;
  instructions?: string;
  precautions?: string;
};

export async function listProgrammes(workspace: Workspace, patientId: string) {
  assertGrant(workspace, "programmes.read");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    await requirePatient(db, workspace.practiceId, patientId);
    const programmes = await db
      .select()
      .from(exerciseProgrammes)
      .where(and(eq(exerciseProgrammes.practiceId, workspace.practiceId), eq(exerciseProgrammes.patientId, patientId)))
      .orderBy(desc(exerciseProgrammes.createdAt));
    const versions = await db
      .select()
      .from(programmeVersions)
      .where(and(eq(programmeVersions.practiceId, workspace.practiceId), eq(programmeVersions.patientId, patientId)))
      .orderBy(asc(programmeVersions.versionNumber));
    const items = await db.select().from(programmeItems).where(eq(programmeItems.practiceId, workspace.practiceId));
    return programmes.map((programme) => ({
      ...programme,
      versions: versions
        .filter((version) => version.programmeId === programme.id)
        .map((version) => ({
          ...version,
          items: items.filter((item) => item.versionId === version.id).sort((a, b) => a.sortOrder - b.sortOrder),
        })),
    }));
  });
}

export async function createProgramme(
  workspace: Workspace,
  patientId: string,
  input: { name: string; issueDate?: string; reviewDate?: string; items: ProgrammeItemInput[] },
) {
  assertGrant(workspace, "programmes.create");
  if (!input.name.trim()) throw new AppError("common.required");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    await requirePatient(db, workspace.practiceId, patientId);
    const programme = await db
      .insert(exerciseProgrammes)
      .values({
        practiceId: workspace.practiceId,
        patientId,
        name: input.name.trim(),
        authorId: workspace.user.id,
      })
      .returning();
    const version = await db
      .insert(programmeVersions)
      .values({
        practiceId: workspace.practiceId,
        programmeId: programme[0].id,
        patientId,
        versionNumber: 1,
        issueDate: input.issueDate || null,
        reviewDate: input.reviewDate || null,
        authorId: workspace.user.id,
      })
      .returning();
    if (input.items.length) {
      await db.insert(programmeItems).values(
        input.items
          .filter((item) => item.name.trim())
          .map((item, index) => ({
            practiceId: workspace.practiceId,
            versionId: version[0].id,
            sortOrder: index,
            name: item.name.trim(),
            description: item.description ?? "",
            setsReps: item.setsReps ?? "",
            frequency: item.frequency ?? "",
            resistance: item.resistance ?? "",
            instructions: item.instructions ?? "",
            precautions: item.precautions ?? "",
          })),
      );
    }
    await writeAudit(db, {
      practiceId: workspace.practiceId,
      actorId: workspace.user.id,
      action: "programme.create",
      targetType: "exercise_programme",
      targetId: programme[0].id,
      outcome: "success",
    });
    return programme[0];
  });
}

export async function reviseProgramme(
  workspace: Workspace,
  patientId: string,
  programmeId: string,
  input: { issueDate?: string; reviewDate?: string; items: ProgrammeItemInput[] },
) {
  assertGrant(workspace, "programmes.edit_draft");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const rows = await db
      .select()
      .from(exerciseProgrammes)
      .where(
        and(
          eq(exerciseProgrammes.practiceId, workspace.practiceId),
          eq(exerciseProgrammes.patientId, patientId),
          eq(exerciseProgrammes.id, programmeId),
        ),
      )
      .limit(1);
    if (!rows[0] || rows[0].status === "retired") throw new AppError("errors.notFound", 404);
    const latest = await db
      .select()
      .from(programmeVersions)
      .where(and(eq(programmeVersions.programmeId, programmeId), eq(programmeVersions.practiceId, workspace.practiceId)))
      .orderBy(desc(programmeVersions.versionNumber))
      .limit(1);
    const version = await db
      .insert(programmeVersions)
      .values({
        practiceId: workspace.practiceId,
        programmeId,
        patientId,
        versionNumber: (latest[0]?.versionNumber ?? 0) + 1,
        issueDate: input.issueDate || null,
        reviewDate: input.reviewDate || null,
        authorId: workspace.user.id,
      })
      .returning();
    if (input.items.length) {
      await db.insert(programmeItems).values(
        input.items
          .filter((item) => item.name.trim())
          .map((item, index) => ({
            practiceId: workspace.practiceId,
            versionId: version[0].id,
            sortOrder: index,
            name: item.name.trim(),
            description: item.description ?? "",
            setsReps: item.setsReps ?? "",
            frequency: item.frequency ?? "",
            resistance: item.resistance ?? "",
            instructions: item.instructions ?? "",
            precautions: item.precautions ?? "",
          })),
      );
    }
    await writeAudit(db, {
      practiceId: workspace.practiceId,
      actorId: workspace.user.id,
      action: "programme.edit",
      targetType: "exercise_programme",
      targetId: programmeId,
      outcome: "success",
    });
    return version[0];
  });
}

export async function publishProgramme(workspace: Workspace, patientId: string, programmeId: string, versionId: string) {
  assertGrant(workspace, "programmes.publish");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const updated = await db
      .update(programmeVersions)
      .set({ status: "published", publishedAt: new Date() })
      .where(
        and(
          eq(programmeVersions.practiceId, workspace.practiceId),
          eq(programmeVersions.patientId, patientId),
          eq(programmeVersions.programmeId, programmeId),
          eq(programmeVersions.id, versionId),
          eq(programmeVersions.status, "draft"),
        ),
      )
      .returning();
    if (!updated[0]) throw new AppError("errors.notFound", 404);
    await db
      .update(exerciseProgrammes)
      .set({ status: "published", updatedAt: new Date() })
      .where(and(eq(exerciseProgrammes.id, programmeId), eq(exerciseProgrammes.practiceId, workspace.practiceId)));
    await writeAudit(db, {
      practiceId: workspace.practiceId,
      actorId: workspace.user.id,
      action: "programme.publish",
      targetType: "exercise_programme",
      targetId: programmeId,
      outcome: "success",
    });
  });
}

export async function retireProgramme(workspace: Workspace, patientId: string, programmeId: string) {
  assertGrant(workspace, "programmes.retire");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const updated = await db
      .update(exerciseProgrammes)
      .set({ status: "retired", updatedAt: new Date() })
      .where(
        and(
          eq(exerciseProgrammes.practiceId, workspace.practiceId),
          eq(exerciseProgrammes.patientId, patientId),
          eq(exerciseProgrammes.id, programmeId),
        ),
      )
      .returning();
    if (!updated[0]) throw new AppError("errors.notFound", 404);
    await writeAudit(db, {
      practiceId: workspace.practiceId,
      actorId: workspace.user.id,
      action: "programme.retire",
      targetType: "exercise_programme",
      targetId: programmeId,
      outcome: "success",
    });
  });
}

export async function deleteProgrammeDraft(workspace: Workspace, patientId: string, programmeId: string) {
  assertGrant(workspace, "programmes.delete_draft");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const rows = await db
      .select()
      .from(exerciseProgrammes)
      .where(
        and(
          eq(exerciseProgrammes.practiceId, workspace.practiceId),
          eq(exerciseProgrammes.patientId, patientId),
          eq(exerciseProgrammes.id, programmeId),
          eq(exerciseProgrammes.status, "draft"),
        ),
      )
      .limit(1);
    if (!rows[0]) throw new AppError("errors.notFound", 404);
    const versions = await db.select().from(programmeVersions).where(eq(programmeVersions.programmeId, programmeId));
    for (const version of versions) {
      await db.delete(programmeItems).where(eq(programmeItems.versionId, version.id));
    }
    await db.delete(programmeVersions).where(eq(programmeVersions.programmeId, programmeId));
    await db.delete(exerciseProgrammes).where(eq(exerciseProgrammes.id, programmeId));
    await writeAudit(db, {
      practiceId: workspace.practiceId,
      actorId: workspace.user.id,
      action: "programme.delete",
      targetType: "exercise_programme",
      targetId: programmeId,
      outcome: "success",
    });
  });
}

export async function listReassessments(workspace: Workspace, patientId: string) {
  assertGrant(workspace, "care.read");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    await requirePatient(db, workspace.practiceId, patientId);
    return db
      .select()
      .from(reassessments)
      .where(and(eq(reassessments.practiceId, workspace.practiceId), eq(reassessments.patientId, patientId)))
      .orderBy(desc(reassessments.careDate));
  });
}

export async function createReassessment(
  workspace: Workspace,
  patientId: string,
  careDate: string,
  payload: Record<string, unknown>,
) {
  assertGrant(workspace, "care.create");
  if (!careDate) throw new AppError("common.required");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    await requirePatient(db, workspace.practiceId, patientId);
    const inserted = await db
      .insert(reassessments)
      .values({
        practiceId: workspace.practiceId,
        patientId,
        careDate,
        payload,
        authorId: workspace.user.id,
      })
      .returning();
    await writeAudit(db, {
      practiceId: workspace.practiceId,
      actorId: workspace.user.id,
      action: "reassessment.create",
      targetType: "reassessment",
      targetId: inserted[0].id,
      outcome: "success",
    });
    return inserted[0];
  });
}

export async function signReassessment(workspace: Workspace, patientId: string, id: string) {
  assertGrant(workspace, "care.sign");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const updated = await db
      .update(reassessments)
      .set({ status: "signed", signedAt: new Date(), signedBy: workspace.user.id })
      .where(
        and(
          eq(reassessments.practiceId, workspace.practiceId),
          eq(reassessments.patientId, patientId),
          eq(reassessments.id, id),
          eq(reassessments.status, "draft"),
        ),
      )
      .returning();
    if (!updated[0]) throw new AppError("errors.notFound", 404);
    await writeAudit(db, {
      practiceId: workspace.practiceId,
      actorId: workspace.user.id,
      action: "reassessment.sign",
      targetType: "reassessment",
      targetId: id,
      outcome: "success",
    });
    return updated[0];
  });
}

export async function updateReassessment(
  workspace: Workspace,
  patientId: string,
  id: string,
  payload: Record<string, unknown>,
  version: number,
) {
  assertGrant(workspace, "care.edit_draft");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const rows = await db
      .select()
      .from(reassessments)
      .where(and(eq(reassessments.practiceId, workspace.practiceId), eq(reassessments.patientId, patientId), eq(reassessments.id, id)))
      .limit(1);
    const current = rows[0];
    if (!current) throw new AppError("errors.notFound", 404);
    if (current.status !== "draft") throw new AppError("errors.forbidden", 403);
    if (current.version !== version) throw new AppError("common.conflict", 409);
    await db
      .update(reassessments)
      .set({ payload, version: current.version + 1, updatedAt: new Date() })
      .where(eq(reassessments.id, id));
    await writeAudit(db, {
      practiceId: workspace.practiceId,
      actorId: workspace.user.id,
      action: "reassessment.edit",
      targetType: "reassessment",
      targetId: id,
      outcome: "success",
    });
  });
}

export async function amendReassessment(
  workspace: Workspace,
  patientId: string,
  id: string,
  payload: Record<string, unknown>,
  reason: string,
) {
  assertGrant(workspace, "care.amend");
  if (!reason.trim()) throw new AppError("common.required");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const rows = await db
      .select()
      .from(reassessments)
      .where(and(eq(reassessments.practiceId, workspace.practiceId), eq(reassessments.patientId, patientId), eq(reassessments.id, id)))
      .limit(1);
    const current = rows[0];
    if (!current || current.status !== "signed") throw new AppError("errors.notFound", 404);
    await db.insert(clinicalAmendments).values({
      practiceId: workspace.practiceId,
      patientId,
      recordType: "reassessment",
      recordId: id,
      authorId: workspace.user.id,
      reason: reason.trim(),
      priorPayload: current.payload,
    });
    await db
      .update(reassessments)
      .set({ payload, version: current.version + 1, updatedAt: new Date() })
      .where(eq(reassessments.id, id));
    await writeAudit(db, {
      practiceId: workspace.practiceId,
      actorId: workspace.user.id,
      action: "reassessment.amend",
      targetType: "reassessment",
      targetId: id,
      outcome: "success",
      reason: reason.trim(),
    });
  });
}

export async function listDischarges(workspace: Workspace, patientId: string) {
  assertGrant(workspace, "care.read");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    await requirePatient(db, workspace.practiceId, patientId);
    return db
      .select()
      .from(discharges)
      .where(and(eq(discharges.practiceId, workspace.practiceId), eq(discharges.patientId, patientId)))
      .orderBy(desc(discharges.createdAt));
  });
}

export async function createDischarge(
  workspace: Workspace,
  patientId: string,
  input: { careDate: string; status: string; goalOutcomes: string; recommendations: string; followUp: string },
) {
  assertGrant(workspace, "care.create");
  if (!input.careDate) throw new AppError("common.required");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    await requirePatient(db, workspace.practiceId, patientId);
    const inserted = await db
      .insert(discharges)
      .values({
        practiceId: workspace.practiceId,
        patientId,
        careDate: input.careDate,
        status: input.status || "completed",
        goalOutcomes: input.goalOutcomes,
        recommendations: input.recommendations,
        followUp: input.followUp,
        authorId: workspace.user.id,
      })
      .returning();
    await writeAudit(db, {
      practiceId: workspace.practiceId,
      actorId: workspace.user.id,
      action: "discharge.create",
      targetType: "discharge",
      targetId: inserted[0].id,
      outcome: "success",
    });
    return inserted[0];
  });
}

export async function reopenDischarge(workspace: Workspace, patientId: string, id: string, reason: string) {
  assertGrant(workspace, "care.amend");
  if (!reason.trim()) throw new AppError("common.required");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const updated = await db
      .update(discharges)
      .set({ reopenedAt: new Date(), reopenReason: reason.trim(), recordStatus: "reopened" })
      .where(and(eq(discharges.practiceId, workspace.practiceId), eq(discharges.patientId, patientId), eq(discharges.id, id)))
      .returning();
    if (!updated[0]) throw new AppError("errors.notFound", 404);
    await writeAudit(db, {
      practiceId: workspace.practiceId,
      actorId: workspace.user.id,
      action: "discharge.reopen",
      targetType: "discharge",
      targetId: id,
      outcome: "success",
      reason: reason.trim(),
    });
    return updated[0];
  });
}

export async function patientTimeline(workspace: Workspace, patientId: string) {
  const items: { date: string; kind: string; title: string; titleKey?: string; status: string; href: string }[] = [];
  const base = `/p/${workspace.slug}/patients/${patientId}`;
  if (can(workspace, "history.read")) {
    const history = await listHistory(workspace, patientId);
    for (const row of history) {
      items.push({
        date: row.createdAt.toISOString().slice(0, 10),
        kind: "history",
        title: String(row.versionNumber),
        titleKey: "patient.history",
        status: row.status,
        href: `${base}/history`,
      });
    }
  }
  if (can(workspace, "care.read")) {
    for (const row of await listAssessments(workspace, patientId)) {
      items.push({ date: String(row.careDate), kind: "assessment", title: "", titleKey: "patient.assessments", status: row.status, href: `${base}/assessments` });
    }
    for (const row of await listSessions(workspace, patientId)) {
      items.push({
        date: String(row.careDate),
        kind: "session",
        title: row.treatedCondition,
        titleKey: row.treatedCondition ? undefined : "patient.sessions",
        status: row.status,
        href: `${base}/sessions`,
      });
    }
    for (const row of await listSoap(workspace, patientId)) {
      items.push({ date: String(row.careDate), kind: "soap", title: "", titleKey: "patient.soap", status: row.status, href: `${base}/soap` });
    }
    for (const row of await listReassessments(workspace, patientId)) {
      items.push({ date: String(row.careDate), kind: "reassessment", title: "", titleKey: "patient.reassessments", status: row.status, href: `${base}/reassessments` });
    }
    for (const row of await listDischarges(workspace, patientId)) {
      items.push({
        date: String(row.careDate),
        kind: "discharge",
        title: "",
        titleKey: row.status === "partial" ? "discharge.partial" : row.status === "referred" ? "discharge.referred" : "discharge.completed",
        status: row.recordStatus,
        href: `${base}/discharge`,
      });
    }
  }
  if (can(workspace, "appointments.read")) {
    const rows = await withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
      await requirePatient(db, workspace.practiceId, patientId);
      return db
        .select({ startsAt: appointments.startsAt, status: appointments.status })
        .from(appointments)
        .where(and(eq(appointments.practiceId, workspace.practiceId), eq(appointments.patientId, patientId)));
    });
    for (const row of rows) {
      items.push({
        date: zonedDate(row.startsAt, workspace.timezone),
        kind: "appointment",
        title: "",
        titleKey: "patient.appointments",
        status: row.status,
        href: `${base}/appointments`,
      });
    }
  }
  if (can(workspace, "programmes.read")) {
    for (const row of await listProgrammes(workspace, patientId)) {
      items.push({
        date: row.createdAt.toISOString().slice(0, 10),
        kind: "programme",
        title: row.name,
        status: row.status,
        href: `${base}/programmes`,
      });
    }
  }
  return items.sort((a, b) => b.date.localeCompare(a.date));
}
