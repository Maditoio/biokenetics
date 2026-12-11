import { and, desc, eq, sql } from "drizzle-orm";
import { withTenant } from "../db/tenant";
import {
  claimLines,
  claimStatusHistory,
  claims,
  invoiceLines,
  invoices,
  patients,
  paymentReversals,
  payments,
  practiceSettings,
  treatmentSessions,
} from "../db/schema";
import { can, type Workspace } from "../access";
import { AppError } from "../errors";
import { writeAudit } from "../audit";
import type { Permission } from "../permissions";

function assertGrant(workspace: Workspace, permission: Permission) {
  if (!can(workspace, permission)) throw new AppError("errors.forbidden", 403);
}

export async function invoiceTotals(db: import("../db/client").Database, practiceId: string, invoiceId: string) {
  const lines = await db
    .select()
    .from(invoiceLines)
    .where(and(eq(invoiceLines.practiceId, practiceId), eq(invoiceLines.invoiceId, invoiceId)));
  const paidRows = await db
    .select()
    .from(payments)
    .where(and(eq(payments.practiceId, practiceId), eq(payments.invoiceId, invoiceId)));
  const total = lines.reduce((sum, line) => sum + line.amountCents, 0);
  const paid = paidRows.filter((row) => !row.reversedAt).reduce((sum, row) => sum + row.amountCents, 0);
  return { lines, payments: paidRows, total, paid, balance: total - paid };
}

export async function listLinkableSessions(workspace: Workspace, patientId: string) {
  assertGrant(workspace, "invoices.create");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const rows = await db
      .select({
        id: treatmentSessions.id,
        careDate: treatmentSessions.careDate,
        treatedCondition: treatmentSessions.treatedCondition,
      })
      .from(treatmentSessions)
      .where(and(eq(treatmentSessions.practiceId, workspace.practiceId), eq(treatmentSessions.patientId, patientId)))
      .orderBy(desc(treatmentSessions.careDate));
    const clinical = can(workspace, "care.read");
    return rows.map((row) => ({
      id: row.id,
      careDate: String(row.careDate),
      label: clinical && row.treatedCondition ? row.treatedCondition : String(row.careDate),
    }));
  });
}

export async function listInvoices(
  workspace: Workspace,
  filters: { patientId?: string; unpaid?: boolean; from?: string; to?: string },
) {
  assertGrant(workspace, "invoices.read");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const clauses = [eq(invoices.practiceId, workspace.practiceId)];
    if (filters.patientId) clauses.push(eq(invoices.patientId, filters.patientId));
    const rows = await db
      .select({
        id: invoices.id,
        number: invoices.number,
        invoiceDate: invoices.invoiceDate,
        status: invoices.status,
        patientId: invoices.patientId,
        fileId: patients.fileId,
        firstName: patients.firstName,
        surname: patients.surname,
      })
      .from(invoices)
      .innerJoin(patients, and(eq(patients.id, invoices.patientId), eq(patients.practiceId, invoices.practiceId)))
      .where(and(...clauses))
      .orderBy(desc(invoices.invoiceDate));
    const result = [];
    for (const row of rows) {
      if (filters.from && String(row.invoiceDate) < filters.from) continue;
      if (filters.to && String(row.invoiceDate) > filters.to) continue;
      const totals = await invoiceTotals(db, workspace.practiceId, row.id);
      if (filters.unpaid && !(row.status === "issued" && totals.balance > 0)) continue;
      result.push({ ...row, invoiceDate: String(row.invoiceDate), ...totals, lines: undefined, payments: undefined });
    }
    return result;
  });
}

export async function getInvoice(workspace: Workspace, invoiceId: string) {
  assertGrant(workspace, "invoices.read");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const rows = await db
      .select()
      .from(invoices)
      .where(and(eq(invoices.practiceId, workspace.practiceId), eq(invoices.id, invoiceId)))
      .limit(1);
    if (!rows[0]) throw new AppError("errors.notFound", 404);
    const totals = await invoiceTotals(db, workspace.practiceId, invoiceId);
    const patient = await db
      .select()
      .from(patients)
      .where(and(eq(patients.practiceId, workspace.practiceId), eq(patients.id, rows[0].patientId)))
      .limit(1);
    const claimRows = can(workspace, "payments.read")
      ? await db
          .select()
          .from(claims)
          .where(and(eq(claims.practiceId, workspace.practiceId), eq(claims.invoiceId, invoiceId)))
      : [];
    const histories = [];
    for (const claim of claimRows) {
      const history = await db
        .select()
        .from(claimStatusHistory)
        .where(eq(claimStatusHistory.claimId, claim.id))
        .orderBy(desc(claimStatusHistory.createdAt));
      histories.push({ ...claim, history });
    }
    return {
      invoice: rows[0],
      patient: patient[0]
        ? { id: patient[0].id, fileId: patient[0].fileId, firstName: patient[0].firstName, surname: patient[0].surname }
        : null,
      ...totals,
      claims: histories,
      canSeePayments: can(workspace, "payments.read"),
    };
  });
}

export async function createInvoice(
  workspace: Workspace,
  input: {
    patientId: string;
    invoiceDate: string;
    lines: { description: string; serviceDate: string; amountCents: number; treatmentSessionId?: string }[];
  },
) {
  assertGrant(workspace, "invoices.create");
  if (!input.patientId || !input.invoiceDate || !input.lines.length) throw new AppError("common.required");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const patient = await db
      .select({ id: patients.id })
      .from(patients)
      .where(and(eq(patients.practiceId, workspace.practiceId), eq(patients.id, input.patientId)))
      .limit(1);
    if (!patient[0]) throw new AppError("errors.notFound", 404);
    const counter = await db
      .update(practiceSettings)
      .set({ invoiceNext: sql`${practiceSettings.invoiceNext} + 1` })
      .where(eq(practiceSettings.practiceId, workspace.practiceId))
      .returning({ next: practiceSettings.invoiceNext, prefix: practiceSettings.invoicePrefix });
    const number = `${counter[0].prefix}-${String(counter[0].next - 1).padStart(5, "0")}`;
    const inserted = await db
      .insert(invoices)
      .values({
        practiceId: workspace.practiceId,
        patientId: input.patientId,
        number,
        invoiceDate: input.invoiceDate,
        createdBy: workspace.user.id,
      })
      .returning();
    for (const line of input.lines) {
      if (!line.description.trim() || line.amountCents < 0) throw new AppError("common.validation");
      if (line.treatmentSessionId) {
        const session = await db
          .select({ id: treatmentSessions.id })
          .from(treatmentSessions)
          .where(
            and(
              eq(treatmentSessions.practiceId, workspace.practiceId),
              eq(treatmentSessions.patientId, input.patientId),
              eq(treatmentSessions.id, line.treatmentSessionId),
            ),
          )
          .limit(1);
        if (!session[0]) throw new AppError("errors.notFound", 404);
      }
      await db.insert(invoiceLines).values({
        practiceId: workspace.practiceId,
        invoiceId: inserted[0].id,
        patientId: input.patientId,
        description: line.description.trim(),
        serviceDate: line.serviceDate || input.invoiceDate,
        amountCents: line.amountCents,
        treatmentSessionId: line.treatmentSessionId || null,
      });
    }
    await writeAudit(db, {
      practiceId: workspace.practiceId,
      actorId: workspace.user.id,
      action: "invoice.create",
      targetType: "invoice",
      targetId: inserted[0].id,
      outcome: "success",
    });
    return inserted[0];
  });
}

export async function updateInvoiceDraft(
  workspace: Workspace,
  invoiceId: string,
  input: { invoiceDate: string; version: number; lines: { description: string; serviceDate: string; amountCents: number; treatmentSessionId?: string }[] },
) {
  assertGrant(workspace, "invoices.edit_draft");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const rows = await db
      .select()
      .from(invoices)
      .where(and(eq(invoices.practiceId, workspace.practiceId), eq(invoices.id, invoiceId)))
      .limit(1);
    const current = rows[0];
    if (!current) throw new AppError("errors.notFound", 404);
    if (current.status !== "draft") throw new AppError("errors.forbidden", 403);
    if (current.version !== input.version) throw new AppError("common.conflict", 409);
    await db.delete(invoiceLines).where(and(eq(invoiceLines.invoiceId, invoiceId), eq(invoiceLines.practiceId, workspace.practiceId)));
    for (const line of input.lines) {
      await db.insert(invoiceLines).values({
        practiceId: workspace.practiceId,
        invoiceId,
        patientId: current.patientId,
        description: line.description.trim(),
        serviceDate: line.serviceDate || input.invoiceDate,
        amountCents: line.amountCents,
        treatmentSessionId: line.treatmentSessionId || null,
      });
    }
    await db
      .update(invoices)
      .set({ invoiceDate: input.invoiceDate, version: current.version + 1, updatedAt: new Date() })
      .where(eq(invoices.id, invoiceId));
    await writeAudit(db, {
      practiceId: workspace.practiceId,
      actorId: workspace.user.id,
      action: "invoice.edit",
      targetType: "invoice",
      targetId: invoiceId,
      outcome: "success",
    });
  });
}

export async function issueInvoice(workspace: Workspace, invoiceId: string) {
  assertGrant(workspace, "invoices.issue");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const rows = await db
      .select()
      .from(invoices)
      .where(and(eq(invoices.practiceId, workspace.practiceId), eq(invoices.id, invoiceId)))
      .limit(1);
    if (!rows[0] || rows[0].status !== "draft") throw new AppError("errors.notFound", 404);
    const totals = await invoiceTotals(db, workspace.practiceId, invoiceId);
    await db
      .update(invoices)
      .set({
        status: "issued",
        issuedSnapshot: { lines: totals.lines, total: totals.total, issuedAt: new Date().toISOString() },
        updatedAt: new Date(),
      })
      .where(eq(invoices.id, invoiceId));
    await writeAudit(db, {
      practiceId: workspace.practiceId,
      actorId: workspace.user.id,
      action: "invoice.issue",
      targetType: "invoice",
      targetId: invoiceId,
      outcome: "success",
    });
  });
}

export async function voidInvoice(workspace: Workspace, invoiceId: string, reason: string) {
  assertGrant(workspace, "invoices.void");
  if (!reason.trim()) throw new AppError("common.required");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const updated = await db
      .update(invoices)
      .set({ status: "void", updatedAt: new Date() })
      .where(and(eq(invoices.practiceId, workspace.practiceId), eq(invoices.id, invoiceId), eq(invoices.status, "issued")))
      .returning();
    if (!updated[0]) throw new AppError("errors.notFound", 404);
    await writeAudit(db, {
      practiceId: workspace.practiceId,
      actorId: workspace.user.id,
      action: "invoice.void",
      targetType: "invoice",
      targetId: invoiceId,
      outcome: "success",
      reason: reason.trim(),
    });
  });
}

export async function deleteInvoiceDraft(workspace: Workspace, invoiceId: string) {
  assertGrant(workspace, "invoices.delete_draft");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const rows = await db
      .select()
      .from(invoices)
      .where(and(eq(invoices.practiceId, workspace.practiceId), eq(invoices.id, invoiceId), eq(invoices.status, "draft")))
      .limit(1);
    if (!rows[0]) throw new AppError("errors.notFound", 404);
    await db.delete(invoiceLines).where(eq(invoiceLines.invoiceId, invoiceId));
    await db.delete(invoices).where(eq(invoices.id, invoiceId));
    await writeAudit(db, {
      practiceId: workspace.practiceId,
      actorId: workspace.user.id,
      action: "invoice.delete",
      targetType: "invoice",
      targetId: invoiceId,
      outcome: "success",
    });
  });
}

export async function recordPayment(
  workspace: Workspace,
  invoiceId: string,
  input: {
    amountCents: number;
    payerType: string;
    method: string;
    paidOn: string;
    reference?: string;
    idempotencyKey: string;
  },
) {
  assertGrant(workspace, "payments.record");
  if (!input.idempotencyKey || input.amountCents <= 0 || !input.paidOn) throw new AppError("common.validation");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const existing = await db
      .select()
      .from(payments)
      .where(and(eq(payments.practiceId, workspace.practiceId), eq(payments.idempotencyKey, input.idempotencyKey)))
      .limit(1);
    if (existing[0]) return existing[0];
    await db.execute(sql`SELECT id FROM invoices WHERE practice_id = ${workspace.practiceId} AND id = ${invoiceId} FOR UPDATE`);
    const rows = await db
      .select()
      .from(invoices)
      .where(and(eq(invoices.practiceId, workspace.practiceId), eq(invoices.id, invoiceId)))
      .limit(1);
    const invoice = rows[0];
    if (!invoice) throw new AppError("errors.notFound", 404);
    if (invoice.status !== "issued") throw new AppError("invoice.notIssued");
    const totals = await invoiceTotals(db, workspace.practiceId, invoiceId);
    if (input.amountCents > totals.balance) throw new AppError("invoice.overpayment");
    const inserted = await db
      .insert(payments)
      .values({
        practiceId: workspace.practiceId,
        invoiceId,
        patientId: invoice.patientId,
        amountCents: input.amountCents,
        payerType: input.payerType === "medical_aid" ? "medical_aid" : "patient",
        method: input.method || "eft",
        paidOn: input.paidOn,
        reference: input.reference ?? "",
        idempotencyKey: input.idempotencyKey,
        createdBy: workspace.user.id,
      })
      .returning();
    await writeAudit(db, {
      practiceId: workspace.practiceId,
      actorId: workspace.user.id,
      action: "payment.record",
      targetType: "payment",
      targetId: inserted[0].id,
      outcome: "success",
    });
    return inserted[0];
  });
}

export async function reversePayment(workspace: Workspace, paymentId: string, reason: string) {
  assertGrant(workspace, "payments.reverse");
  if (!reason.trim()) throw new AppError("common.required");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const rows = await db
      .select()
      .from(payments)
      .where(and(eq(payments.practiceId, workspace.practiceId), eq(payments.id, paymentId)))
      .limit(1);
    if (!rows[0] || rows[0].reversedAt) throw new AppError("errors.notFound", 404);
    await db.update(payments).set({ reversedAt: new Date() }).where(eq(payments.id, paymentId));
    await db.insert(paymentReversals).values({
      practiceId: workspace.practiceId,
      paymentId,
      reason: reason.trim(),
      actorId: workspace.user.id,
    });
    await writeAudit(db, {
      practiceId: workspace.practiceId,
      actorId: workspace.user.id,
      action: "payment.reverse",
      targetType: "payment",
      targetId: paymentId,
      outcome: "success",
      reason: reason.trim(),
    });
  });
}

const CLAIM_STATUSES = ["not_submitted", "submitted", "pending", "paid", "rejected", "partially_paid"];

export async function createClaim(
  workspace: Workspace,
  invoiceId: string,
  input: { reference: string; lineIds?: string[]; notes?: string },
) {
  assertGrant(workspace, "payments.update_claim");
  if (!input.reference.trim()) throw new AppError("common.required");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const rows = await db
      .select()
      .from(invoices)
      .where(and(eq(invoices.practiceId, workspace.practiceId), eq(invoices.id, invoiceId)))
      .limit(1);
    if (!rows[0]) throw new AppError("errors.notFound", 404);
    const inserted = await db
      .insert(claims)
      .values({
        practiceId: workspace.practiceId,
        invoiceId,
        patientId: rows[0].patientId,
        reference: input.reference.trim(),
        notes: input.notes ?? "",
      })
      .returning();
    await db.insert(claimStatusHistory).values({
      practiceId: workspace.practiceId,
      claimId: inserted[0].id,
      fromStatus: null,
      toStatus: "not_submitted",
      note: input.notes ?? "",
      actorId: workspace.user.id,
    });
    const lines = await db.select().from(invoiceLines).where(eq(invoiceLines.invoiceId, invoiceId));
    const selected = input.lineIds?.length ? lines.filter((line) => input.lineIds!.includes(line.id)) : lines;
    for (const line of selected) {
      await db.insert(claimLines).values({
        practiceId: workspace.practiceId,
        claimId: inserted[0].id,
        invoiceLineId: line.id,
      });
    }
    await writeAudit(db, {
      practiceId: workspace.practiceId,
      actorId: workspace.user.id,
      action: "claim.create",
      targetType: "claim",
      targetId: inserted[0].id,
      outcome: "success",
    });
    return inserted[0];
  });
}

export async function updateClaim(workspace: Workspace, claimId: string, status: string, note: string) {
  assertGrant(workspace, "payments.update_claim");
  if (!CLAIM_STATUSES.includes(status)) throw new AppError("common.validation");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const rows = await db
      .select()
      .from(claims)
      .where(and(eq(claims.practiceId, workspace.practiceId), eq(claims.id, claimId)))
      .limit(1);
    const current = rows[0];
    if (!current) throw new AppError("errors.notFound", 404);
    if (current.status === "rejected" && status !== "submitted" && status !== "rejected") {
      throw new AppError("common.validation");
    }
    await db.update(claims).set({ status, notes: note, updatedAt: new Date() }).where(eq(claims.id, claimId));
    await db.insert(claimStatusHistory).values({
      practiceId: workspace.practiceId,
      claimId,
      fromStatus: current.status,
      toStatus: status,
      note,
      actorId: workspace.user.id,
    });
    await writeAudit(db, {
      practiceId: workspace.practiceId,
      actorId: workspace.user.id,
      action: "claim.update",
      targetType: "claim",
      targetId: claimId,
      outcome: "success",
      reason: note || null,
    });
  });
}

export async function listOutstandingClaims(workspace: Workspace) {
  assertGrant(workspace, "payments.read");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const rows = await db
      .select({
        id: claims.id,
        reference: claims.reference,
        status: claims.status,
        invoiceId: claims.invoiceId,
        patientId: claims.patientId,
        notes: claims.notes,
        number: invoices.number,
        fileId: patients.fileId,
        firstName: patients.firstName,
        surname: patients.surname,
      })
      .from(claims)
      .innerJoin(invoices, and(eq(invoices.id, claims.invoiceId), eq(invoices.practiceId, claims.practiceId)))
      .innerJoin(patients, and(eq(patients.id, claims.patientId), eq(patients.practiceId, claims.practiceId)))
      .where(eq(claims.practiceId, workspace.practiceId))
      .orderBy(desc(claims.updatedAt));
    return rows.filter((row) => row.status !== "paid");
  });
}

export async function financialExportRows(workspace: Workspace) {
  assertGrant(workspace, "reports.export");
  assertGrant(workspace, "invoices.read");
  const rows = await listInvoices(workspace, {});
  await withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    await writeAudit(db, {
      practiceId: workspace.practiceId,
      actorId: workspace.user.id,
      action: "report.financial",
      targetType: "invoice_list",
      outcome: "success",
    });
  });
  return rows;
}
