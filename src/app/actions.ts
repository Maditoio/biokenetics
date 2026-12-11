"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireWorkspace, requireUser, isOperator, listMemberships, getSessionUser } from "@/lib/access";
import { fail, type ActionResult, AppError } from "@/lib/errors";
import { parseMoneyToCents } from "@/lib/format";
import { zonedLocalToUtc } from "@/lib/timezone";
import { listLinkableSessions, updateInvoiceDraft } from "@/lib/services/finance";
import { updateReassessment } from "@/lib/services/clinical";
import {
  handleInboundWhatsApp,
  saveWhatsAppSettings,
  sendAppointmentReminder,
  sendDueReminders,
} from "@/lib/services/whatsapp";
import {
  registerPatient,
  revealSaId,
  searchPatientOptions,
  setPatientArchive,
  updatePatient,
} from "@/lib/services/patients";
import {
  amendAssessment,
  amendReassessment,
  amendSession,
  amendSoap,
  createAssessment,
  createDischarge,
  createProgramme,
  createReassessment,
  createSession,
  createSoap,
  deleteAssessmentDraft,
  deleteProgrammeDraft,
  deleteSessionDraft,
  deleteSoapDraft,
  publishProgramme,
  reopenDischarge,
  retireProgramme,
  reviseProgramme,
  saveHistory,
  signAssessment,
  signReassessment,
  signSession,
  signSoap,
  updateAssessment,
  updateSession,
  updateSoap,
} from "@/lib/services/clinical";
import {
  changeAppointmentStatus,
  createAppointment,
  deleteAppointmentDraft,
  updateAppointment,
} from "@/lib/services/schedule";
import {
  createClaim,
  createInvoice,
  deleteInvoiceDraft,
  financialExportRows,
  issueInvoice,
  recordPayment,
  reversePayment,
  updateClaim,
  voidInvoice,
} from "@/lib/services/finance";
import { setAttachmentStatus, uploadAttachment } from "@/lib/services/attachments";
import { createReportDraft, issueReport, updateReportDraft } from "@/lib/services/reports";
import {
  assignRole,
  completeInvitation,
  createRole,
  inviteMember,
  lookupInvitation,
  provisionPractice,
  revokeInvitation,
  saveRoleGrants,
  setMembershipStatus,
  transferOwnership,
  updateSettings,
} from "@/lib/services/admin";
import {
  resetMemberAuthenticator,
  resetUserAuthenticatorAsOperator,
  searchUsersForOperator,
  type OperatorUserMatch,
} from "@/lib/services/authenticator";
import { createCredentialUser, findUserByEmail } from "@/lib/accounts";
import { rateLimit } from "@/lib/rate-limit";

function text(form: FormData, key: string) {
  return String(form.get(key) ?? "").trim();
}

function refresh(slug: string) {
  revalidatePath(`/p/${slug}`, "layout");
}

function practiceInstant(value: string, timeZone: string) {
  if (!value) throw new AppError("common.required");
  try {
    const instant = zonedLocalToUtc(value, timeZone);
    if (Number.isNaN(instant.getTime())) throw new Error("invalid-time");
    return instant.toISOString();
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError("common.validation");
  }
}

function fromError(error: unknown): ActionResult {
  if (error instanceof AppError && "matches" in error) {
    return { ok: false, error: error.key, matches: (error as AppError & { matches?: { id: string; fileId: string; name: string }[] }).matches };
  }
  return fail(error);
}

export async function searchPatientOptionsAction(
  slug: string,
  query: string,
): Promise<{ id: string; fileId: string; firstName: string; surname: string }[]> {
  try {
    const workspace = await requireWorkspace(slug);
    if (!rateLimit(`search:${workspace.user.id}`, 80, 60_000)) return [];
    return await searchPatientOptions(workspace, query);
  } catch {
    return [];
  }
}

export async function registerPatientAction(slug: string, form: FormData): Promise<ActionResult> {
  try {
    const workspace = await requireWorkspace(slug);
    if (!rateLimit(`search:${workspace.user.id}`, 60, 60_000)) return { ok: false, error: "errors.rateLimited" };
    const created = await registerPatient(workspace, {
      firstName: text(form, "firstName"),
      surname: text(form, "surname"),
      saId: text(form, "saId"),
      dateOfBirth: text(form, "dateOfBirth"),
      gender: text(form, "gender"),
      phone: text(form, "phone"),
      email: text(form, "email"),
      address: text(form, "address"),
      medicalAidName: text(form, "medicalAidName"),
      medicalAidNumber: text(form, "medicalAidNumber"),
      primaryCondition: text(form, "primaryCondition"),
      referringSource: text(form, "referringSource"),
      registrationDate: text(form, "registrationDate"),
      confirmDuplicate: form.get("confirmDuplicate") === "on",
    });
    refresh(slug);
    return { ok: true, id: created.id, message: "common.saved" };
  } catch (error) {
    return fromError(error);
  }
}

export async function updatePatientAction(slug: string, patientId: string, form: FormData): Promise<ActionResult> {
  try {
    const workspace = await requireWorkspace(slug);
    await updatePatient(workspace, patientId, {
      firstName: text(form, "firstName"),
      surname: text(form, "surname"),
      saId: text(form, "saId"),
      dateOfBirth: text(form, "dateOfBirth"),
      gender: text(form, "gender"),
      phone: text(form, "phone"),
      email: text(form, "email"),
      address: text(form, "address"),
      medicalAidName: text(form, "medicalAidName"),
      medicalAidNumber: text(form, "medicalAidNumber"),
      primaryCondition: text(form, "primaryCondition"),
      referringSource: text(form, "referringSource"),
      registrationDate: text(form, "registrationDate"),
      version: Number(text(form, "version") || "1"),
    });
    refresh(slug);
    return { ok: true, message: "common.saved" };
  } catch (error) {
    return fromError(error);
  }
}

export async function archivePatientAction(slug: string, patientId: string, archive: boolean, form: FormData): Promise<ActionResult> {
  try {
    const workspace = await requireWorkspace(slug);
    await setPatientArchive(workspace, patientId, archive, text(form, "reason"));
    refresh(slug);
    return { ok: true, message: "common.saved" };
  } catch (error) {
    return fromError(error);
  }
}

export async function revealSaIdAction(slug: string, patientId: string): Promise<ActionResult> {
  try {
    const workspace = await requireWorkspace(slug);
    const value = await revealSaId(workspace, patientId);
    return { ok: true, extra: value };
  } catch (error) {
    return fromError(error);
  }
}

export async function saveHistoryAction(slug: string, patientId: string, form: FormData): Promise<ActionResult> {
  try {
    const workspace = await requireWorkspace(slug);
    const keys = [
      "presenting",
      "injuries",
      "surgeries",
      "diagnoses",
      "medications",
      "rehab",
      "allergies",
      "family",
      "occupation",
      "lifestyle",
      "investigations",
    ];
    const payload: Record<string, string> = {};
    for (const key of keys) payload[key] = text(form, key);
    await saveHistory(workspace, patientId, payload);
    refresh(slug);
    return { ok: true, message: "common.saved" };
  } catch (error) {
    return fromError(error);
  }
}

function payloadFrom(form: FormData, keys: string[]) {
  const payload: Record<string, unknown> = {};
  for (const key of keys) payload[key] = text(form, key);
  return payload;
}

const assessmentKeys = [
  "subjective",
  "pain",
  "posture",
  "rom",
  "strength",
  "flexibility",
  "coordination",
  "balance",
  "functional",
  "cardio",
  "anthropometrics",
  "outcomes",
  "interpretation",
  "impairments",
  "limitations",
  "goals",
  "proposed",
];

export async function createAssessmentAction(slug: string, patientId: string, form: FormData): Promise<ActionResult> {
  try {
    const workspace = await requireWorkspace(slug);
    await createAssessment(workspace, patientId, text(form, "careDate"), payloadFrom(form, assessmentKeys));
    refresh(slug);
    return { ok: true, message: "common.saved" };
  } catch (error) {
    return fromError(error);
  }
}

export async function updateAssessmentAction(slug: string, patientId: string, id: string, form: FormData): Promise<ActionResult> {
  try {
    const workspace = await requireWorkspace(slug);
    await updateAssessment(workspace, patientId, id, payloadFrom(form, assessmentKeys), Number(text(form, "version") || "1"));
    refresh(slug);
    return { ok: true, message: "common.saved" };
  } catch (error) {
    return fromError(error);
  }
}

export async function signAssessmentAction(slug: string, patientId: string, id: string): Promise<ActionResult> {
  try {
    const workspace = await requireWorkspace(slug);
    await signAssessment(workspace, patientId, id);
    refresh(slug);
    return { ok: true, message: "common.saved" };
  } catch (error) {
    return fromError(error);
  }
}

export async function amendAssessmentAction(slug: string, patientId: string, id: string, form: FormData): Promise<ActionResult> {
  try {
    const workspace = await requireWorkspace(slug);
    await amendAssessment(workspace, patientId, id, payloadFrom(form, assessmentKeys), text(form, "reason"));
    refresh(slug);
    return { ok: true, message: "common.saved" };
  } catch (error) {
    return fromError(error);
  }
}

export async function deleteAssessmentAction(slug: string, patientId: string, id: string): Promise<ActionResult> {
  try {
    const workspace = await requireWorkspace(slug);
    await deleteAssessmentDraft(workspace, patientId, id);
    refresh(slug);
    return { ok: true, message: "common.saved" };
  } catch (error) {
    return fromError(error);
  }
}

export async function createSoapAction(slug: string, patientId: string, form: FormData): Promise<ActionResult> {
  try {
    const workspace = await requireWorkspace(slug);
    await createSoap(workspace, patientId, {
      careDate: text(form, "careDate"),
      subjective: text(form, "subjective"),
      objective: text(form, "objective"),
      assessment: text(form, "assessment"),
      plan: text(form, "plan"),
      assessmentId: text(form, "assessmentId") || undefined,
      sessionId: text(form, "sessionId") || undefined,
      reassessmentId: text(form, "reassessmentId") || undefined,
    });
    refresh(slug);
    return { ok: true, message: "common.saved" };
  } catch (error) {
    return fromError(error);
  }
}

export async function updateSoapAction(slug: string, patientId: string, id: string, form: FormData): Promise<ActionResult> {
  try {
    const workspace = await requireWorkspace(slug);
    await updateSoap(workspace, patientId, id, {
      subjective: text(form, "subjective"),
      objective: text(form, "objective"),
      assessment: text(form, "assessment"),
      plan: text(form, "plan"),
      version: Number(text(form, "version") || "1"),
    });
    refresh(slug);
    return { ok: true, message: "common.saved" };
  } catch (error) {
    return fromError(error);
  }
}

export async function signSoapAction(slug: string, patientId: string, id: string): Promise<ActionResult> {
  try {
    await signSoap(await requireWorkspace(slug), patientId, id);
    refresh(slug);
    return { ok: true, message: "common.saved" };
  } catch (error) {
    return fromError(error);
  }
}

export async function amendSoapAction(slug: string, patientId: string, id: string, form: FormData): Promise<ActionResult> {
  try {
    await amendSoap(await requireWorkspace(slug), patientId, id, {
      subjective: text(form, "subjective"),
      objective: text(form, "objective"),
      assessment: text(form, "assessment"),
      plan: text(form, "plan"),
      reason: text(form, "reason"),
    });
    refresh(slug);
    return { ok: true, message: "common.saved" };
  } catch (error) {
    return fromError(error);
  }
}

export async function deleteSoapAction(slug: string, patientId: string, id: string): Promise<ActionResult> {
  try {
    await deleteSoapDraft(await requireWorkspace(slug), patientId, id);
    refresh(slug);
    return { ok: true, message: "common.saved" };
  } catch (error) {
    return fromError(error);
  }
}

function sessionInput(form: FormData) {
  return {
    careDate: text(form, "careDate"),
    startTime: text(form, "startTime"),
    endTime: text(form, "endTime"),
    treatedCondition: text(form, "treatedCondition"),
    interventions: text(form, "interventions"),
    dosage: text(form, "dosage"),
    activityKind: text(form, "activityKind"),
    tolerance: text(form, "tolerance"),
    painBefore: text(form, "painBefore"),
    painAfter: text(form, "painAfter"),
    adverseEvents: text(form, "adverseEvents"),
    nextRecommendations: text(form, "nextRecommendations"),
    appointmentId: text(form, "appointmentId") || undefined,
  };
}

export async function createSessionAction(slug: string, patientId: string, form: FormData): Promise<ActionResult> {
  try {
    await createSession(await requireWorkspace(slug), patientId, sessionInput(form));
    refresh(slug);
    return { ok: true, message: "common.saved" };
  } catch (error) {
    return fromError(error);
  }
}

export async function updateSessionAction(slug: string, patientId: string, id: string, form: FormData): Promise<ActionResult> {
  try {
    await updateSession(await requireWorkspace(slug), patientId, id, {
      ...sessionInput(form),
      version: Number(text(form, "version") || "1"),
    });
    refresh(slug);
    return { ok: true, message: "common.saved" };
  } catch (error) {
    return fromError(error);
  }
}

export async function signSessionAction(slug: string, patientId: string, id: string): Promise<ActionResult> {
  try {
    await signSession(await requireWorkspace(slug), patientId, id);
    refresh(slug);
    return { ok: true, message: "common.saved" };
  } catch (error) {
    return fromError(error);
  }
}

export async function amendSessionAction(slug: string, patientId: string, id: string, form: FormData): Promise<ActionResult> {
  try {
    await amendSession(await requireWorkspace(slug), patientId, id, { ...sessionInput(form), reason: text(form, "reason") });
    refresh(slug);
    return { ok: true, message: "common.saved" };
  } catch (error) {
    return fromError(error);
  }
}

export async function deleteSessionAction(slug: string, patientId: string, id: string): Promise<ActionResult> {
  try {
    await deleteSessionDraft(await requireWorkspace(slug), patientId, id);
    refresh(slug);
    return { ok: true, message: "common.saved" };
  } catch (error) {
    return fromError(error);
  }
}

function programmeItems(form: FormData) {
  const names = form.getAll("itemName").map(String);
  return names.map((name, index) => ({
    name,
    description: String(form.getAll("itemDescription")[index] ?? ""),
    setsReps: String(form.getAll("itemSets")[index] ?? ""),
    frequency: String(form.getAll("itemFrequency")[index] ?? ""),
    resistance: String(form.getAll("itemResistance")[index] ?? ""),
    instructions: String(form.getAll("itemInstructions")[index] ?? ""),
    precautions: String(form.getAll("itemPrecautions")[index] ?? ""),
  }));
}

export async function createProgrammeAction(slug: string, patientId: string, form: FormData): Promise<ActionResult> {
  try {
    await createProgramme(await requireWorkspace(slug), patientId, {
      name: text(form, "name"),
      issueDate: text(form, "issueDate"),
      reviewDate: text(form, "reviewDate"),
      items: programmeItems(form),
    });
    refresh(slug);
    return { ok: true, message: "common.saved" };
  } catch (error) {
    return fromError(error);
  }
}

export async function reviseProgrammeAction(slug: string, patientId: string, programmeId: string, form: FormData): Promise<ActionResult> {
  try {
    await reviseProgramme(await requireWorkspace(slug), patientId, programmeId, {
      issueDate: text(form, "issueDate"),
      reviewDate: text(form, "reviewDate"),
      items: programmeItems(form),
    });
    refresh(slug);
    return { ok: true, message: "common.saved" };
  } catch (error) {
    return fromError(error);
  }
}

export async function publishProgrammeAction(slug: string, patientId: string, programmeId: string, versionId: string): Promise<ActionResult> {
  try {
    await publishProgramme(await requireWorkspace(slug), patientId, programmeId, versionId);
    refresh(slug);
    return { ok: true, message: "common.saved" };
  } catch (error) {
    return fromError(error);
  }
}

export async function retireProgrammeAction(slug: string, patientId: string, programmeId: string): Promise<ActionResult> {
  try {
    await retireProgramme(await requireWorkspace(slug), patientId, programmeId);
    refresh(slug);
    return { ok: true, message: "common.saved" };
  } catch (error) {
    return fromError(error);
  }
}

export async function deleteProgrammeAction(slug: string, patientId: string, programmeId: string): Promise<ActionResult> {
  try {
    await deleteProgrammeDraft(await requireWorkspace(slug), patientId, programmeId);
    refresh(slug);
    return { ok: true, message: "common.saved" };
  } catch (error) {
    return fromError(error);
  }
}

const reassessmentKeys = [
  "pain",
  "rom",
  "strength",
  "balance",
  "functional",
  "cardio",
  "anthropometrics",
  "outcomes",
  "reported",
  "interpretation",
  "progress",
  "remaining",
  "plan",
];

function reassessmentPayload(form: FormData) {
  const payload = payloadFrom(form, reassessmentKeys);
  const names = form.getAll("measureName").map(String);
  payload.measures = names.map((name, index) => ({
    name,
    value: String(form.getAll("measureValue")[index] ?? ""),
    unit: String(form.getAll("measureUnit")[index] ?? ""),
    side: String(form.getAll("measureSide")[index] ?? ""),
    date: text(form, "careDate"),
  }));
  return payload;
}

export async function createReassessmentAction(slug: string, patientId: string, form: FormData): Promise<ActionResult> {
  try {
    await createReassessment(await requireWorkspace(slug), patientId, text(form, "careDate"), reassessmentPayload(form));
    refresh(slug);
    return { ok: true, message: "common.saved" };
  } catch (error) {
    return fromError(error);
  }
}

export async function updateReassessmentAction(slug: string, patientId: string, id: string, form: FormData): Promise<ActionResult> {
  try {
    await updateReassessment(
      await requireWorkspace(slug),
      patientId,
      id,
      reassessmentPayload(form),
      Number(text(form, "version") || "1"),
    );
    refresh(slug);
    return { ok: true, message: "common.saved" };
  } catch (error) {
    return fromError(error);
  }
}

export async function signReassessmentAction(slug: string, patientId: string, id: string): Promise<ActionResult> {
  try {
    await signReassessment(await requireWorkspace(slug), patientId, id);
    refresh(slug);
    return { ok: true, message: "common.saved" };
  } catch (error) {
    return fromError(error);
  }
}

export async function amendReassessmentAction(slug: string, patientId: string, id: string, form: FormData): Promise<ActionResult> {
  try {
    await amendReassessment(await requireWorkspace(slug), patientId, id, reassessmentPayload(form), text(form, "reason"));
    refresh(slug);
    return { ok: true, message: "common.saved" };
  } catch (error) {
    return fromError(error);
  }
}

export async function createDischargeAction(slug: string, patientId: string, form: FormData): Promise<ActionResult> {
  try {
    await createDischarge(await requireWorkspace(slug), patientId, {
      careDate: text(form, "careDate"),
      status: text(form, "status"),
      goalOutcomes: text(form, "goalOutcomes"),
      recommendations: text(form, "recommendations"),
      followUp: text(form, "followUp"),
    });
    refresh(slug);
    return { ok: true, message: "common.saved" };
  } catch (error) {
    return fromError(error);
  }
}

export async function reopenDischargeAction(slug: string, patientId: string, id: string, form: FormData): Promise<ActionResult> {
  try {
    await reopenDischarge(await requireWorkspace(slug), patientId, id, text(form, "reason"));
    refresh(slug);
    return { ok: true, message: "common.saved" };
  } catch (error) {
    return fromError(error);
  }
}

export async function createAppointmentAction(slug: string, form: FormData): Promise<ActionResult> {
  try {
    const workspace = await requireWorkspace(slug);
    await createAppointment(workspace, {
      patientId: text(form, "patientId"),
      practitionerId: text(form, "practitionerId") || undefined,
      startsAt: practiceInstant(text(form, "startsAt"), workspace.timezone),
      endsAt: practiceInstant(text(form, "endsAt"), workspace.timezone),
      type: text(form, "type"),
      reason: text(form, "reason"),
      notes: text(form, "notes"),
      overlapOverride: form.get("overlapOverride") === "on",
    });
    refresh(slug);
    return { ok: true, message: "common.saved" };
  } catch (error) {
    return fromError(error);
  }
}

export async function updateAppointmentAction(slug: string, id: string, form: FormData): Promise<ActionResult> {
  try {
    const workspace = await requireWorkspace(slug);
    await updateAppointment(workspace, id, {
      patientId: text(form, "patientId"),
      practitionerId: text(form, "practitionerId") || undefined,
      startsAt: practiceInstant(text(form, "startsAt"), workspace.timezone),
      endsAt: practiceInstant(text(form, "endsAt"), workspace.timezone),
      type: text(form, "type"),
      reason: text(form, "reason"),
      notes: text(form, "notes"),
      overlapOverride: form.get("overlapOverride") === "on",
      version: Number(text(form, "version") || "1"),
    });
    refresh(slug);
    return { ok: true, message: "common.saved" };
  } catch (error) {
    return fromError(error);
  }
}

export async function appointmentStatusAction(slug: string, id: string, status: string, form?: FormData): Promise<ActionResult> {
  try {
    await changeAppointmentStatus(await requireWorkspace(slug), id, status, form ? text(form, "reason") : undefined);
    refresh(slug);
    return { ok: true, message: "common.saved" };
  } catch (error) {
    return fromError(error);
  }
}

export async function deleteAppointmentAction(slug: string, id: string): Promise<ActionResult> {
  try {
    await deleteAppointmentDraft(await requireWorkspace(slug), id);
    refresh(slug);
    return { ok: true, message: "common.saved" };
  } catch (error) {
    return fromError(error);
  }
}

function invoiceLinesFrom(form: FormData) {
  const descriptions = form.getAll("description").map(String);
  const dates = form.getAll("serviceDate").map(String);
  const amounts = form.getAll("amount").map(String);
  const sessions = form.getAll("treatmentSessionId").map(String);
  const lines = [];
  for (let index = 0; index < descriptions.length; index += 1) {
    const description = descriptions[index]?.trim() ?? "";
    const amount = amounts[index]?.trim() ?? "";
    if (!description && !amount) continue;
    const amountCents = parseMoneyToCents(amount);
    if (!description || amountCents === null) throw new AppError("common.validation");
    lines.push({
      description,
      serviceDate: dates[index] || text(form, "invoiceDate"),
      amountCents,
      treatmentSessionId: sessions[index] || undefined,
    });
  }
  if (!lines.length) throw new AppError("common.required");
  return lines;
}

export async function listLinkableSessionsAction(slug: string, patientId: string) {
  try {
    return await listLinkableSessions(await requireWorkspace(slug), patientId);
  } catch {
    return [];
  }
}

export async function createInvoiceAction(slug: string, form: FormData): Promise<ActionResult> {
  try {
    const created = await createInvoice(await requireWorkspace(slug), {
      patientId: text(form, "patientId"),
      invoiceDate: text(form, "invoiceDate"),
      lines: invoiceLinesFrom(form),
    });
    refresh(slug);
    return { ok: true, id: created.id, message: "common.saved" };
  } catch (error) {
    return fromError(error);
  }
}

export async function updateInvoiceAction(slug: string, invoiceId: string, form: FormData): Promise<ActionResult> {
  try {
    await updateInvoiceDraft(await requireWorkspace(slug), invoiceId, {
      invoiceDate: text(form, "invoiceDate"),
      version: Number(text(form, "version") || "1"),
      lines: invoiceLinesFrom(form),
    });
    refresh(slug);
    return { ok: true, message: "common.saved" };
  } catch (error) {
    return fromError(error);
  }
}

export async function issueInvoiceAction(slug: string, id: string): Promise<ActionResult> {
  try {
    await issueInvoice(await requireWorkspace(slug), id);
    refresh(slug);
    return { ok: true, message: "common.saved" };
  } catch (error) {
    return fromError(error);
  }
}

export async function voidInvoiceAction(slug: string, id: string, form: FormData): Promise<ActionResult> {
  try {
    await voidInvoice(await requireWorkspace(slug), id, text(form, "reason"));
    refresh(slug);
    return { ok: true, message: "common.saved" };
  } catch (error) {
    return fromError(error);
  }
}

export async function deleteInvoiceAction(slug: string, id: string): Promise<ActionResult> {
  try {
    await deleteInvoiceDraft(await requireWorkspace(slug), id);
    refresh(slug);
    return { ok: true, message: "common.saved" };
  } catch (error) {
    return fromError(error);
  }
}

export async function recordPaymentAction(slug: string, invoiceId: string, form: FormData): Promise<ActionResult> {
  try {
    const amountCents = parseMoneyToCents(text(form, "amount"));
    if (amountCents === null) throw new AppError("common.validation");
    await recordPayment(await requireWorkspace(slug), invoiceId, {
      amountCents,
      payerType: text(form, "payerType"),
      method: text(form, "method"),
      paidOn: text(form, "paidOn"),
      reference: text(form, "reference"),
      idempotencyKey:
        text(form, "idempotencyKey") + `:${text(form, "paidOn")}:${amountCents}:${text(form, "reference")}:${text(form, "payerType")}`,
    });
    refresh(slug);
    return { ok: true, message: "common.saved" };
  } catch (error) {
    return fromError(error);
  }
}

export async function reversePaymentAction(slug: string, paymentId: string, form: FormData): Promise<ActionResult> {
  try {
    await reversePayment(await requireWorkspace(slug), paymentId, text(form, "reason"));
    refresh(slug);
    return { ok: true, message: "common.saved" };
  } catch (error) {
    return fromError(error);
  }
}

export async function createClaimAction(slug: string, invoiceId: string, form: FormData): Promise<ActionResult> {
  try {
    await createClaim(await requireWorkspace(slug), invoiceId, {
      reference: text(form, "reference"),
      notes: text(form, "notes"),
      lineIds: form.getAll("lineId").map(String),
    });
    refresh(slug);
    return { ok: true, message: "common.saved" };
  } catch (error) {
    return fromError(error);
  }
}

export async function updateClaimAction(slug: string, claimId: string, form: FormData): Promise<ActionResult> {
  try {
    await updateClaim(await requireWorkspace(slug), claimId, text(form, "status"), text(form, "note"));
    refresh(slug);
    return { ok: true, message: "common.saved" };
  } catch (error) {
    return fromError(error);
  }
}

export async function exportFinanceAction(slug: string): Promise<ActionResult & { csv?: string }> {
  try {
    const rows = await financialExportRows(await requireWorkspace(slug));
    const csv = ["number,fileId,date,status,total,paid,balance"]
      .concat(rows.map((row) => [row.number, row.fileId, row.invoiceDate, row.status, row.total, row.paid, row.balance].join(",")))
      .join("\n");
    return { ok: true, csv };
  } catch (error) {
    return fromError(error);
  }
}

export async function uploadAttachmentAction(slug: string, patientId: string, form: FormData): Promise<ActionResult> {
  try {
    const workspace = await requireWorkspace(slug);
    if (!rateLimit(`upload:${workspace.user.id}`, 20, 60_000)) return { ok: false, error: "errors.rateLimited" };
    const file = form.get("file");
    if (!(file instanceof File)) throw new AppError("common.required");
    const bytes = Buffer.from(await file.arrayBuffer());
    await uploadAttachment(workspace, patientId, { name: file.name, bytes });
    refresh(slug);
    return { ok: true, message: "common.saved" };
  } catch (error) {
    return fromError(error);
  }
}

export async function attachmentStatusAction(slug: string, id: string, status: "cleared" | "rejected"): Promise<ActionResult> {
  try {
    await setAttachmentStatus(await requireWorkspace(slug), id, status);
    refresh(slug);
    return { ok: true, message: "common.saved" };
  } catch (error) {
    return fromError(error);
  }
}

export async function createReportAction(slug: string, patientId: string, form: FormData): Promise<ActionResult> {
  try {
    const created = await createReportDraft(await requireWorkspace(slug), patientId, text(form, "periodStart"), text(form, "periodEnd"));
    refresh(slug);
    return { ok: true, id: created.id, message: "common.saved" };
  } catch (error) {
    return fromError(error);
  }
}

export async function updateReportAction(slug: string, patientId: string, reportId: string, form: FormData): Promise<ActionResult> {
  try {
    await updateReportDraft(await requireWorkspace(slug), patientId, reportId, {
      baseline: text(form, "baseline"),
      treatment: text(form, "treatment"),
      findings: text(form, "findings"),
      progress: text(form, "progress"),
      recommendations: text(form, "recommendations"),
      clinicianName: text(form, "clinicianName"),
      version: Number(text(form, "version") || "1"),
    });
    refresh(slug);
    return { ok: true, message: "common.saved" };
  } catch (error) {
    return fromError(error);
  }
}

export async function issueReportAction(slug: string, patientId: string, reportId: string): Promise<ActionResult> {
  try {
    await issueReport(await requireWorkspace(slug), patientId, reportId);
    refresh(slug);
    return { ok: true, message: "common.saved" };
  } catch (error) {
    return fromError(error);
  }
}

export async function inviteMemberAction(slug: string, form: FormData): Promise<ActionResult> {
  try {
    const result = await inviteMember(await requireWorkspace(slug), text(form, "email"), text(form, "roleId"));
    refresh(slug);
    return {
      ok: true,
      message: result.emailed ? "members.inviteEmailed" : "members.inviteShown",
      extra: result.emailed ? undefined : result.link,
    };
  } catch (error) {
    return fromError(error);
  }
}

export async function revokeInvitationAction(slug: string, id: string): Promise<ActionResult> {
  try {
    await revokeInvitation(await requireWorkspace(slug), id);
    refresh(slug);
    return { ok: true, message: "common.saved" };
  } catch (error) {
    return fromError(error);
  }
}

export async function assignRoleAction(slug: string, membershipId: string, form: FormData): Promise<ActionResult> {
  try {
    await assignRole(await requireWorkspace(slug), membershipId, text(form, "roleId"), text(form, "reason"));
    refresh(slug);
    return { ok: true, message: "common.saved" };
  } catch (error) {
    return fromError(error);
  }
}

export async function membershipStatusAction(slug: string, membershipId: string, status: "active" | "suspended", form: FormData): Promise<ActionResult> {
  try {
    await setMembershipStatus(await requireWorkspace(slug), membershipId, status, text(form, "reason"));
    refresh(slug);
    return { ok: true, message: "common.saved" };
  } catch (error) {
    return fromError(error);
  }
}

export async function resetMemberAuthenticatorAction(slug: string, membershipId: string, form: FormData): Promise<ActionResult> {
  try {
    const workspace = await requireWorkspace(slug);
    if (!rateLimit(`mfa-reset:${workspace.user.id}`, 20, 60_000)) return { ok: false, error: "errors.rateLimited" };
    if (text(form, "confirm") !== "yes") throw new AppError("members.resetAuthenticatorConfirmRequired");
    await resetMemberAuthenticator(workspace, membershipId);
    refresh(slug);
    return { ok: true, message: "members.resetAuthenticatorSuccess" };
  } catch (error) {
    return fromError(error);
  }
}

export async function transferOwnershipAction(slug: string, form: FormData): Promise<ActionResult> {
  try {
    await transferOwnership(await requireWorkspace(slug), text(form, "membershipId"), text(form, "reason"));
    refresh(slug);
    return { ok: true, message: "common.saved" };
  } catch (error) {
    return fromError(error);
  }
}

export async function createRoleAction(slug: string, form: FormData): Promise<ActionResult> {
  try {
    const created = await createRole(await requireWorkspace(slug), text(form, "name"), text(form, "sourceRoleId") || undefined);
    refresh(slug);
    return { ok: true, id: created.id, message: "common.saved" };
  } catch (error) {
    return fromError(error);
  }
}

export async function saveRoleAction(slug: string, roleId: string, form: FormData): Promise<ActionResult> {
  try {
    await saveRoleGrants(await requireWorkspace(slug), roleId, form.getAll("grant").map(String));
    refresh(slug);
    return { ok: true, message: "common.saved" };
  } catch (error) {
    return fromError(error);
  }
}

export async function saveWhatsAppSettingsAction(slug: string, form: FormData): Promise<ActionResult> {
  try {
    await saveWhatsAppSettings(await requireWorkspace(slug), {
      enabled: form.get("enabled") === "on",
      phoneNumberId: text(form, "phoneNumberId"),
      displayNumber: text(form, "displayNumber"),
      accessToken: text(form, "accessToken"),
      verifyToken: text(form, "verifyToken"),
      appSecret: text(form, "appSecret"),
      remindersEnabled: form.get("remindersEnabled") === "on",
      reminderHours: Number(text(form, "reminderHours") || "24"),
      bookingOpen: text(form, "bookingOpen"),
      bookingClose: text(form, "bookingClose"),
      bookingSlotMinutes: Number(text(form, "bookingSlotMinutes") || "45"),
      bookingDays: form.getAll("bookingDay").map(String).join(",") || "1,2,3,4,5",
    });
    refresh(slug);
    return { ok: true, message: "settings.saved" };
  } catch (error) {
    return fromError(error);
  }
}

export async function sendReminderAction(slug: string, appointmentId: string): Promise<ActionResult> {
  try {
    const status = await sendAppointmentReminder(await requireWorkspace(slug), appointmentId);
    refresh(slug);
    return { ok: true, message: status === "sent" ? "whatsapp.reminderSent" : "whatsapp.reminderStored" };
  } catch (error) {
    return fromError(error);
  }
}

export async function sendDueRemindersAction(slug: string): Promise<ActionResult> {
  try {
    const workspace = await requireWorkspace(slug);
    if (!workspace.grants.has("appointments.edit") && !workspace.grants.has("admin.settings.edit")) {
      throw new AppError("errors.forbidden", 403);
    }
    await sendDueReminders(workspace.practiceId);
    refresh(slug);
    return { ok: true, message: "whatsapp.remindersChecked" };
  } catch (error) {
    return fromError(error);
  }
}

export async function simulateWhatsAppAction(slug: string, form: FormData): Promise<ActionResult> {
  try {
    const workspace = await requireWorkspace(slug);
    if (process.env.APP_ENV === "production") throw new AppError("errors.forbidden", 403);
    if (!workspace.grants.has("appointments.edit") && !workspace.grants.has("admin.settings.edit")) {
      throw new AppError("errors.forbidden", 403);
    }
    await handleInboundWhatsApp({
      practiceId: workspace.practiceId,
      phone: text(form, "phone"),
      body: text(form, "body"),
    });
    refresh(slug);
    return { ok: true, message: "whatsapp.simulated" };
  } catch (error) {
    return fromError(error);
  }
}

export async function updateSettingsAction(slug: string, form: FormData): Promise<ActionResult> {
  try {
    await updateSettings(await requireWorkspace(slug), {
      displayName: text(form, "displayName"),
      timezone: text(form, "timezone"),
      currency: text(form, "currency"),
      invoicePrefix: text(form, "invoicePrefix"),
      fileSizeLimit: Number(text(form, "fileSizeLimit") || "5000000"),
      address: text(form, "address"),
      phone: text(form, "phone"),
      email: text(form, "email"),
      invoiceFooter: text(form, "invoiceFooter"),
    });
    refresh(slug);
    return { ok: true, message: "settings.saved" };
  } catch (error) {
    return fromError(error);
  }
}

export async function searchOperatorUsersAction(query: string): Promise<OperatorUserMatch[]> {
  try {
    const current = await requireUser();
    if (!(await isOperator(current.id))) return [];
    if (!current.twoFactorEnabled) return [];
    if (!rateLimit(`mfa-search:${current.id}`, 40, 60_000)) return [];
    return await searchUsersForOperator(current.id, query);
  } catch {
    return [];
  }
}

export async function resetOperatorAuthenticatorAction(userId: string, form: FormData): Promise<ActionResult> {
  try {
    const current = await requireUser();
    if (!(await isOperator(current.id))) throw new AppError("operator.notOperator", 403);
    if (!current.twoFactorEnabled) throw new AppError("errors.forbidden", 403);
    if (!rateLimit(`mfa-reset:${current.id}`, 20, 60_000)) return { ok: false, error: "errors.rateLimited" };
    if (text(form, "confirm") !== "yes") throw new AppError("operator.resetAuthenticatorConfirmRequired");
    await resetUserAuthenticatorAsOperator(current.id, userId);
    revalidatePath("/operator");
    return { ok: true, message: "operator.resetAuthenticatorSuccess" };
  } catch (error) {
    return fromError(error);
  }
}

export async function createPracticeAction(form: FormData): Promise<ActionResult> {
  try {
    const current = await requireUser();
    if (!(await isOperator(current.id))) throw new AppError("operator.notOperator", 403);
    if (!current.twoFactorEnabled) throw new AppError("errors.forbidden", 403);
    const result = await provisionPractice(current.id, {
      slug: text(form, "slug"),
      name: text(form, "name"),
      ownerEmail: text(form, "ownerEmail"),
    });
    revalidatePath("/operator");
    return {
      ok: true,
      message: result.emailed ? "members.inviteEmailed" : "members.inviteShown",
      extra: result.emailed ? undefined : result.link,
    };
  } catch (error) {
    return fromError(error);
  }
}

export async function acceptInvitationAction(token: string, form: FormData): Promise<ActionResult> {
  try {
    const invitation = await lookupInvitation(token);
    if (!invitation || invitation.revoked_at || invitation.accepted_at || new Date(invitation.expires_at) < new Date()) {
      throw new AppError("auth.inviteInvalid");
    }
    const email = invitation.email;
    let userId: string;
    const existing = await findUserByEmail(email);
    const current = await getSessionUser();
    if (existing) {
      if (!current || current.email.toLowerCase() !== email.toLowerCase()) {
        throw new AppError("auth.inviteInvalid");
      }
      userId = existing.id;
    } else {
      const password = text(form, "password");
      const name = text(form, "name");
      if (password.length < 10 || !name) throw new AppError("common.validation");
      userId = await createCredentialUser({ name, email, password });
    }
    await completeInvitation(token, userId, email);
    return { ok: true, message: "common.saved" };
  } catch (error) {
    return fromError(error);
  }
}

export async function routeAfterSignIn(): Promise<string> {
  const current = await requireUser();
  const memberships = (await listMemberships(current.id)).filter((item) => item.status === "active");
  if (memberships.length === 1) return `/p/${memberships[0].slug}`;
  if (memberships.length > 1) return "/workspaces";
  if (await isOperator(current.id)) return "/operator";
  return "/no-access";
}

export async function signOutCleanup() {
  redirect("/sign-in");
}
