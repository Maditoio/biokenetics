import { and, count, desc, eq, ilike, or, sql, type SQL } from "drizzle-orm";
import { withTenant } from "../db/tenant";
import { patients, practiceSettings } from "../db/schema";
import { can, type Workspace } from "../access";
import { AppError } from "../errors";
import { writeAudit } from "../audit";
import { decryptSecret, encryptSecret, lookupHash, validateSaId } from "../crypto";
import type { Database } from "../db/client";
import type { Permission } from "../permissions";

export type PatientInput = {
  firstName: string;
  surname: string;
  saId?: string;
  dateOfBirth: string;
  gender: string;
  phone?: string;
  email?: string;
  address?: string;
  medicalAidName?: string;
  medicalAidNumber?: string;
  primaryCondition?: string;
  referringSource?: string;
  registrationDate: string;
  confirmDuplicate?: boolean;
};

function assertGrant(workspace: Workspace, permission: Permission) {
  if (!can(workspace, permission)) throw new AppError("errors.forbidden", 403);
}

function clinicalView(workspace: Workspace) {
  return can(workspace, "history.read") || can(workspace, "care.read");
}

export function presentPatient(workspace: Workspace, row: typeof patients.$inferSelect) {
  const base = {
    id: row.id,
    fileId: row.fileId,
    firstName: row.firstName,
    surname: row.surname,
    dateOfBirth: String(row.dateOfBirth),
    status: row.status,
    medicalAidName: row.medicalAidName,
    medicalAidNumber: row.medicalAidNumber,
    version: row.version,
  };
  if (!clinicalView(workspace) && can(workspace, "invoices.read")) {
    return {
      ...base,
      phone: row.phone,
      email: "",
      address: "",
      gender: "",
      primaryCondition: "",
      referringSource: "",
      registrationDate: String(row.registrationDate),
      saIdLast4: null as string | null,
      hasSaId: false,
    };
  }
  return {
    ...base,
    phone: row.phone,
    email: row.email,
    address: row.address,
    gender: row.gender,
    primaryCondition: row.primaryCondition,
    referringSource: row.referringSource,
    registrationDate: String(row.registrationDate),
    saIdLast4: row.saIdLast4,
    hasSaId: Boolean(row.saIdEncrypted),
  };
}

function likePattern(value: string) {
  return `%${value.replace(/[\\%_]/g, "\\$&")}%`;
}

export const PATIENT_LIST_PAGE_SIZE = 20;

function patientListFilters(workspace: Workspace, query: string, status: string): SQL[] {
  const filters: SQL[] = [eq(patients.practiceId, workspace.practiceId)];
  if (status === "archived") filters.push(eq(patients.status, "archived"));
  else if (status !== "all") filters.push(eq(patients.status, "active"));
  const q = query.trim().slice(0, 120);
  if (q) {
    const pattern = likePattern(q);
    const digits = q.replace(/\s+/g, "");
    const compact = likePattern(digits);
    const clauses = [
      ilike(patients.fileId, pattern),
      ilike(patients.firstName, pattern),
      ilike(patients.surname, pattern),
      ilike(patients.phone, pattern),
      ilike(patients.email, pattern),
      ilike(patients.address, pattern),
      sql`concat(${patients.firstName}, ' ', ${patients.surname}) ilike ${pattern}`,
      sql`concat(${patients.surname}, ' ', ${patients.firstName}) ilike ${pattern}`,
    ];
    if (digits !== q) {
      clauses.push(ilike(patients.phone, compact), ilike(patients.fileId, compact));
    }
    if (/^\d{13}$/.test(digits)) {
      clauses.push(eq(patients.saIdLookup, lookupHash(workspace.practiceId, digits)));
    }
    filters.push(or(...clauses)!);
  }
  return filters;
}

async function auditPatientList(db: Database, workspace: Workspace) {
  await writeAudit(db, {
    practiceId: workspace.practiceId,
    actorId: workspace.user.id,
    action: "patient.read",
    targetType: "patient_list",
    outcome: "success",
  });
}

export async function searchPatients(workspace: Workspace, query: string, status: string) {
  assertGrant(workspace, "patients.read");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const rows = await db
      .select()
      .from(patients)
      .where(and(...patientListFilters(workspace, query, status)))
      .orderBy(desc(patients.createdAt), desc(patients.id))
      .limit(200);
    await auditPatientList(db, workspace);
    return rows.map((row) => presentPatient(workspace, row));
  });
}

export async function listPatients(
  workspace: Workspace,
  options: { query?: string; status: string; page?: number },
) {
  assertGrant(workspace, "patients.read");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const filters = patientListFilters(workspace, options.query ?? "", options.status);
    const where = and(...filters);
    const counted = await db.select({ total: count() }).from(patients).where(where);
    const total = Number(counted[0]?.total ?? 0);
    const pageSize = PATIENT_LIST_PAGE_SIZE;
    const pageCount = Math.max(1, Math.ceil(total / pageSize) || 1);
    const requested = Number.isFinite(options.page) ? Math.trunc(options.page ?? 1) : 1;
    const page = Math.min(Math.max(1, requested || 1), pageCount);
    const rows = await db
      .select()
      .from(patients)
      .where(where)
      .orderBy(desc(patients.createdAt), desc(patients.id))
      .limit(pageSize)
      .offset((page - 1) * pageSize);
    await auditPatientList(db, workspace);
    return {
      patients: rows.map((row) => presentPatient(workspace, row)),
      total,
      page,
      pageSize,
      pageCount,
    };
  });
}

export async function listRecentPatients(workspace: Workspace, limit = 6) {
  assertGrant(workspace, "patients.read");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const rows = await db
      .select()
      .from(patients)
      .where(and(eq(patients.practiceId, workspace.practiceId), eq(patients.status, "active")))
      .orderBy(desc(patients.createdAt))
      .limit(limit);
    return rows.map((row) => presentPatient(workspace, row));
  });
}

export async function searchPatientOptions(workspace: Workspace, query: string) {
  const q = query.trim();
  if (!q) return [];
  const rows = await searchPatients(workspace, q, "active");
  return rows.slice(0, 20).map((row) => ({
    id: row.id,
    fileId: row.fileId,
    firstName: row.firstName,
    surname: row.surname,
  }));
}

export async function getPatient(workspace: Workspace, patientId: string) {
  assertGrant(workspace, "patients.read");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const rows = await db
      .select()
      .from(patients)
      .where(and(eq(patients.practiceId, workspace.practiceId), eq(patients.id, patientId)))
      .limit(1);
    const row = rows[0];
    if (!row) throw new AppError("errors.notFound", 404);
    await writeAudit(db, {
      practiceId: workspace.practiceId,
      actorId: workspace.user.id,
      action: "patient.read",
      targetType: "patient",
      targetId: row.id,
      outcome: "success",
    });
    return presentPatient(workspace, row);
  });
}

async function findMatches(
  db: Parameters<Parameters<typeof withTenant>[1]>[0] extends never ? never : import("../db/client").Database,
  workspace: Workspace,
  input: PatientInput,
) {
  const rows = await db
    .select()
    .from(patients)
    .where(eq(patients.practiceId, workspace.practiceId));
  const first = input.firstName.trim().toLowerCase();
  const surname = input.surname.trim().toLowerCase();
  const phone = (input.phone ?? "").trim();
  const email = (input.email ?? "").trim().toLowerCase();
  return rows
    .filter((row) => {
      const nameMatch = row.firstName.toLowerCase() === first && row.surname.toLowerCase() === surname;
      const dobMatch = String(row.dateOfBirth) === input.dateOfBirth;
      const contactMatch = (phone && row.phone === phone) || (email && row.email.toLowerCase() === email);
      return (nameMatch && dobMatch) || (nameMatch && contactMatch);
    })
    .slice(0, 5)
    .map((row) => ({ id: row.id, fileId: row.fileId, name: `${row.firstName} ${row.surname}` }));
}

export async function registerPatient(workspace: Workspace, input: PatientInput) {
  assertGrant(workspace, "patients.create");
  if (!input.firstName.trim() || !input.surname.trim() || !input.dateOfBirth || !input.registrationDate) {
    throw new AppError("common.required");
  }
  let encrypted: string | null = null;
  let lookup: string | null = null;
  let last4: string | null = null;
  if (input.saId?.trim()) {
    const checked = validateSaId(input.saId, input.dateOfBirth);
    if (!checked.ok) throw new AppError(checked.reason === "dob" ? "patients.dobMismatch" : "patients.invalidId");
    encrypted = encryptSecret(checked.value);
    lookup = lookupHash(workspace.practiceId, checked.value);
    last4 = checked.value.slice(-4);
  }
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    if (lookup) {
      const existing = await db
        .select({ id: patients.id })
        .from(patients)
        .where(and(eq(patients.practiceId, workspace.practiceId), eq(patients.saIdLookup, lookup)))
        .limit(1);
      if (existing[0]) throw new AppError("patients.exactDuplicate");
    }
    const matches = await findMatches(db, workspace, input);
    if (matches.length && !input.confirmDuplicate) {
      const error = new AppError("patients.duplicateWarning");
      (error as AppError & { matches?: typeof matches }).matches = matches;
      throw Object.assign(error, { matches });
    }
    const counter = await db
      .update(practiceSettings)
      .set({ fileIdNext: sql`${practiceSettings.fileIdNext} + 1` })
      .where(eq(practiceSettings.practiceId, workspace.practiceId))
      .returning({ next: practiceSettings.fileIdNext });
    const assigned = (counter[0]?.next ?? 2) - 1;
    const fileId = String(assigned).padStart(6, "0");
    const inserted = await db
      .insert(patients)
      .values({
        practiceId: workspace.practiceId,
        fileId,
        firstName: input.firstName.trim(),
        surname: input.surname.trim(),
        saIdEncrypted: encrypted,
        saIdLookup: lookup,
        saIdLast4: last4,
        dateOfBirth: input.dateOfBirth,
        gender: input.gender || "unspecified",
        phone: input.phone?.trim() ?? "",
        email: input.email?.trim() ?? "",
        address: input.address?.trim() ?? "",
        medicalAidName: input.medicalAidName?.trim() ?? "",
        medicalAidNumber: input.medicalAidNumber?.trim() ?? "",
        primaryCondition: input.primaryCondition?.trim() ?? "",
        referringSource: input.referringSource?.trim() ?? "",
        registrationDate: input.registrationDate,
        createdBy: workspace.user.id,
      })
      .returning();
    await writeAudit(db, {
      practiceId: workspace.practiceId,
      actorId: workspace.user.id,
      action: "patient.create",
      targetType: "patient",
      targetId: inserted[0].id,
      outcome: "success",
    });
    return inserted[0];
  });
}

export async function updatePatient(workspace: Workspace, patientId: string, input: PatientInput & { version: number }) {
  assertGrant(workspace, "patients.edit");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const rows = await db
      .select()
      .from(patients)
      .where(and(eq(patients.practiceId, workspace.practiceId), eq(patients.id, patientId)))
      .limit(1);
    const current = rows[0];
    if (!current) throw new AppError("errors.notFound", 404);
    if (current.version !== input.version) throw new AppError("common.conflict", 409);
    let encrypted = current.saIdEncrypted;
    let lookup = current.saIdLookup;
    let last4 = current.saIdLast4;
    if (input.saId?.trim()) {
      const checked = validateSaId(input.saId, input.dateOfBirth);
      if (!checked.ok) throw new AppError(checked.reason === "dob" ? "patients.dobMismatch" : "patients.invalidId");
      encrypted = encryptSecret(checked.value);
      lookup = lookupHash(workspace.practiceId, checked.value);
      last4 = checked.value.slice(-4);
      const existing = await db
        .select({ id: patients.id })
        .from(patients)
        .where(and(eq(patients.practiceId, workspace.practiceId), eq(patients.saIdLookup, lookup)))
        .limit(1);
      if (existing[0] && existing[0].id !== patientId) throw new AppError("patients.exactDuplicate");
    }
    const updated = await db
      .update(patients)
      .set({
        firstName: input.firstName.trim(),
        surname: input.surname.trim(),
        saIdEncrypted: encrypted,
        saIdLookup: lookup,
        saIdLast4: last4,
        dateOfBirth: input.dateOfBirth,
        gender: input.gender || current.gender,
        phone: input.phone?.trim() ?? "",
        email: input.email?.trim() ?? "",
        address: input.address?.trim() ?? "",
        medicalAidName: input.medicalAidName?.trim() ?? "",
        medicalAidNumber: input.medicalAidNumber?.trim() ?? "",
        primaryCondition: input.primaryCondition?.trim() ?? "",
        referringSource: input.referringSource?.trim() ?? "",
        version: current.version + 1,
        updatedAt: new Date(),
      })
      .where(and(eq(patients.id, patientId), eq(patients.practiceId, workspace.practiceId), eq(patients.version, input.version)))
      .returning();
    if (!updated[0]) throw new AppError("common.conflict", 409);
    await writeAudit(db, {
      practiceId: workspace.practiceId,
      actorId: workspace.user.id,
      action: "patient.edit",
      targetType: "patient",
      targetId: patientId,
      outcome: "success",
    });
    return updated[0];
  });
}

export async function setPatientArchive(workspace: Workspace, patientId: string, archive: boolean, reason: string) {
  assertGrant(workspace, archive ? "patients.archive" : "patients.restore");
  if (!reason.trim()) throw new AppError("common.required");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const updated = await db
      .update(patients)
      .set({
        status: archive ? "archived" : "active",
        archivedAt: archive ? new Date() : null,
        updatedAt: new Date(),
      })
      .where(and(eq(patients.practiceId, workspace.practiceId), eq(patients.id, patientId)))
      .returning();
    if (!updated[0]) throw new AppError("errors.notFound", 404);
    await writeAudit(db, {
      practiceId: workspace.practiceId,
      actorId: workspace.user.id,
      action: archive ? "patient.archive" : "patient.restore",
      targetType: "patient",
      targetId: patientId,
      outcome: "success",
      reason: reason.trim(),
    });
    return updated[0];
  });
}

export async function revealSaId(workspace: Workspace, patientId: string) {
  assertGrant(workspace, "patients.edit");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const rows = await db
      .select()
      .from(patients)
      .where(and(eq(patients.practiceId, workspace.practiceId), eq(patients.id, patientId)))
      .limit(1);
    if (!rows[0]?.saIdEncrypted) throw new AppError("errors.notFound", 404);
    await writeAudit(db, {
      practiceId: workspace.practiceId,
      actorId: workspace.user.id,
      action: "patient.reveal_id",
      targetType: "patient",
      targetId: patientId,
      outcome: "success",
    });
    return decryptSecret(rows[0].saIdEncrypted);
  });
}

export async function listPatientOptions(workspace: Workspace) {
  assertGrant(workspace, "patients.read");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const rows = await db
      .select({
        id: patients.id,
        fileId: patients.fileId,
        firstName: patients.firstName,
        surname: patients.surname,
      })
      .from(patients)
      .where(and(eq(patients.practiceId, workspace.practiceId), eq(patients.status, "active")))
      .orderBy(patients.surname)
      .limit(300);
    return rows;
  });
}
