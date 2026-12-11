import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { and, desc, eq } from "drizzle-orm";
import { withTenant } from "../db/tenant";
import { assessments, patients, practiceSettings, progressReports, reassessments, treatmentSessions } from "../db/schema";
import { can, type Workspace } from "../access";
import { AppError } from "../errors";
import { writeAudit } from "../audit";
import { readPrivateFile, storePrivateFile } from "../files";

export async function listReports(workspace: Workspace, patientId: string) {
  if (!can(workspace, "reports.read") || !can(workspace, "care.read")) throw new AppError("errors.forbidden", 403);
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    return db
      .select()
      .from(progressReports)
      .where(and(eq(progressReports.practiceId, workspace.practiceId), eq(progressReports.patientId, patientId)))
      .orderBy(desc(progressReports.createdAt));
  });
}

export async function createReportDraft(
  workspace: Workspace,
  patientId: string,
  periodStart: string,
  periodEnd: string,
) {
  if (!can(workspace, "reports.generate") || !can(workspace, "care.read")) throw new AppError("errors.forbidden", 403);
  if (!periodStart || !periodEnd) throw new AppError("common.required");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const patient = await db
      .select()
      .from(patients)
      .where(and(eq(patients.practiceId, workspace.practiceId), eq(patients.id, patientId)))
      .limit(1);
    if (!patient[0]) throw new AppError("errors.notFound", 404);
    const baselineRows = await db
      .select()
      .from(assessments)
      .where(and(eq(assessments.practiceId, workspace.practiceId), eq(assessments.patientId, patientId)))
      .orderBy(assessments.careDate);
    const sessions = await db
      .select()
      .from(treatmentSessions)
      .where(and(eq(treatmentSessions.practiceId, workspace.practiceId), eq(treatmentSessions.patientId, patientId)));
    const reviews = await db
      .select()
      .from(reassessments)
      .where(and(eq(reassessments.practiceId, workspace.practiceId), eq(reassessments.patientId, patientId)))
      .orderBy(desc(reassessments.careDate));
    const baselinePayload = (baselineRows[0]?.payload ?? {}) as Record<string, unknown>;
    const latest = (reviews[0]?.payload ?? {}) as Record<string, unknown>;
    const inserted = await db
      .insert(progressReports)
      .values({
        practiceId: workspace.practiceId,
        patientId,
        periodStart,
        periodEnd,
        baseline: String(baselinePayload.interpretation ?? baselinePayload.subjective ?? ""),
        treatment: sessions
          .filter((session) => String(session.careDate) >= periodStart && String(session.careDate) <= periodEnd)
          .map((session) => `${session.careDate}: ${session.interventions}`)
          .join("\n"),
        findings: String(latest.interpretation ?? latest.progress ?? ""),
        progress: String(latest.progress ?? ""),
        recommendations: String(latest.plan ?? ""),
        clinicianName: workspace.user.name,
        authorId: workspace.user.id,
      })
      .returning();
    await writeAudit(db, {
      practiceId: workspace.practiceId,
      actorId: workspace.user.id,
      action: "report.create",
      targetType: "progress_report",
      targetId: inserted[0].id,
      outcome: "success",
    });
    return inserted[0];
  });
}

export async function updateReportDraft(
  workspace: Workspace,
  patientId: string,
  reportId: string,
  input: {
    baseline: string;
    treatment: string;
    findings: string;
    progress: string;
    recommendations: string;
    clinicianName: string;
    version: number;
  },
) {
  if (!can(workspace, "reports.generate") || !can(workspace, "care.read")) throw new AppError("errors.forbidden", 403);
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const rows = await db
      .select()
      .from(progressReports)
      .where(
        and(
          eq(progressReports.practiceId, workspace.practiceId),
          eq(progressReports.patientId, patientId),
          eq(progressReports.id, reportId),
        ),
      )
      .limit(1);
    const current = rows[0];
    if (!current) throw new AppError("errors.notFound", 404);
    if (current.status !== "draft") throw new AppError("errors.forbidden", 403);
    if (current.version !== input.version) throw new AppError("common.conflict", 409);
    await db
      .update(progressReports)
      .set({ ...input, version: current.version + 1, updatedAt: new Date() })
      .where(eq(progressReports.id, reportId));
    await writeAudit(db, {
      practiceId: workspace.practiceId,
      actorId: workspace.user.id,
      action: "report.edit",
      targetType: "progress_report",
      targetId: reportId,
      outcome: "success",
    });
  });
}

function pdfSafe(value: string): string {
  return value.replace(/[^\u0009\u000a\u000d\u0020-\u007e\u00a0-\u00ff]/g, "?");
}

function wrapText(text: string, font: { widthOfTextAtSize: (value: string, size: number) => number }, size: number, width: number): string[] {
  const lines: string[] = [];
  for (const paragraph of pdfSafe(text || "—").split("\n")) {
    const words = paragraph.split(/\s+/).filter(Boolean);
    if (!words.length) {
      lines.push("");
      continue;
    }
    let current = "";
    for (const word of words) {
      const next = current ? `${current} ${word}` : word;
      if (font.widthOfTextAtSize(next, size) <= width) current = next;
      else {
        if (current) lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

async function buildPdf(workspace: Workspace, reportId: string) {
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const rows = await db
      .select()
      .from(progressReports)
      .where(and(eq(progressReports.practiceId, workspace.practiceId), eq(progressReports.id, reportId)))
      .limit(1);
    const report = rows[0];
    if (!report) throw new AppError("errors.notFound", 404);
    const patient = await db
      .select()
      .from(patients)
      .where(and(eq(patients.practiceId, workspace.practiceId), eq(patients.id, report.patientId)))
      .limit(1);
    const settings = await db
      .select()
      .from(practiceSettings)
      .where(eq(practiceSettings.practiceId, workspace.practiceId))
      .limit(1);
    const practice = settings[0];
    const pdf = await PDFDocument.create();
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
    const ink = rgb(0.08, 0.1, 0.16);
    const muted = rgb(0.32, 0.36, 0.44);
    const rule = rgb(0.78, 0.81, 0.86);
    const accent = rgb(0.27, 0.27, 0.72);
    let page = pdf.addPage([595, 842]);
    let y = 792;
    const left = 48;
    const width = 499;

    const ensure = (needed: number) => {
      if (y - needed < 56) {
        page = pdf.addPage([595, 842]);
        y = 792;
      }
    };

    const writeLines = (lines: string[], size: number, useBold = false, color = ink) => {
      for (const line of lines) {
        ensure(size + 8);
        page.drawText(line || " ", { x: left, y, size, font: useBold ? bold : font, color });
        y -= size + 5;
      }
    };

    page.drawRectangle({ x: 0, y: 812, width: 595, height: 30, color: accent });
    page.drawText(pdfSafe(practice?.displayName || workspace.displayName).slice(0, 70), {
      x: left,
      y: 822,
      size: 12,
      font: bold,
      color: rgb(1, 1, 1),
    });
    y = 786;
    writeLines(wrapText("Clinical progress report", bold, 18, width), 18, true);
    y -= 4;
    const contact = [practice?.address, practice?.phone, practice?.email].filter(Boolean).join("  ·  ");
    if (contact) writeLines(wrapText(contact, font, 9, width), 9, false, muted);
    y -= 6;
    page.drawLine({ start: { x: left, y }, end: { x: left + width, y }, thickness: 1, color: rule });
    y -= 18;

    const meta = [
      ["Patient", `${patient[0]?.firstName ?? ""} ${patient[0]?.surname ?? ""}`.trim()],
      ["File ID", patient[0]?.fileId ?? ""],
      ["Reporting period", `${String(report.periodStart)} to ${String(report.periodEnd)}`],
      ["Clinician", report.clinicianName],
      ["Status", report.status === "issued" ? "Issued" : "Draft"],
    ];
    for (const [label, value] of meta) {
      ensure(16);
      page.drawText(label, { x: left, y, size: 9, font: bold, color: muted });
      page.drawText(pdfSafe(value).slice(0, 80), { x: left + 120, y, size: 10, font, color: ink });
      y -= 16;
    }
    y -= 8;

    const sections = [
      ["Baseline", report.baseline],
      ["Treatment received", report.treatment],
      ["Reassessment findings", report.findings],
      ["Progress against goals", report.progress],
      ["Recommendations for follow-up or discharge", report.recommendations],
    ];
    for (const [title, body] of sections) {
      ensure(28);
      page.drawText(title, { x: left, y, size: 12, font: bold, color: accent });
      y -= 16;
      writeLines(wrapText(body, font, 10, width), 10);
      y -= 10;
    }

    if (practice?.invoiceFooter) {
      ensure(24);
      writeLines(wrapText(practice.invoiceFooter, font, 8, width), 8, false, muted);
    }

    const pages = pdf.getPages();
    pages.forEach((item, index) => {
      item.drawText(`${index + 1} / ${pages.length}`, { x: 500, y: 28, size: 8, font, color: muted });
      item.drawText(pdfSafe(practice?.displayName || workspace.displayName).slice(0, 60), {
        x: left,
        y: 28,
        size: 8,
        font,
        color: muted,
      });
    });

    const bytes = Buffer.from(await pdf.save());
    return { report, bytes, fileId: patient[0]?.fileId ?? "" };
  });
}

export async function issueReport(workspace: Workspace, patientId: string, reportId: string) {
  if (!can(workspace, "reports.generate") || !can(workspace, "care.read")) throw new AppError("errors.forbidden", 403);
  const built = await buildPdf(workspace, reportId);
  if (built.report.patientId !== patientId) throw new AppError("errors.notFound", 404);
  const pdfPath = `${workspace.practiceId}/${patientId}/reports/${reportId}.pdf`;
  await storePrivateFile(pdfPath, built.bytes, "application/pdf");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    await db
      .update(progressReports)
      .set({ status: "issued", issuedAt: new Date(), pdfPath, updatedAt: new Date() })
      .where(and(eq(progressReports.id, reportId), eq(progressReports.practiceId, workspace.practiceId)));
    await writeAudit(db, {
      practiceId: workspace.practiceId,
      actorId: workspace.user.id,
      action: "report.issue",
      targetType: "progress_report",
      targetId: reportId,
      outcome: "success",
    });
  });
}

export async function downloadReport(workspace: Workspace, reportId: string) {
  if (!can(workspace, "reports.export") || !can(workspace, "care.read")) throw new AppError("errors.forbidden", 403);
  const built = await buildPdf(workspace, reportId);
  if (built.report.status === "issued" && built.report.pdfPath) {
    const stored = await readPrivateFile(built.report.pdfPath);
    await withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
      await writeAudit(db, {
        practiceId: workspace.practiceId,
        actorId: workspace.user.id,
        action: "report.export",
        targetType: "progress_report",
        targetId: reportId,
        outcome: "success",
      });
    });
    return { bytes: stored ?? built.bytes, fileId: built.fileId };
  }
  if (!can(workspace, "reports.read")) throw new AppError("errors.forbidden", 403);
  return { bytes: built.bytes, fileId: built.fileId };
}

export async function getReport(workspace: Workspace, patientId: string, reportId: string) {
  if (!can(workspace, "reports.read") || !can(workspace, "care.read")) throw new AppError("errors.forbidden", 403);
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const rows = await db
      .select()
      .from(progressReports)
      .where(
        and(
          eq(progressReports.practiceId, workspace.practiceId),
          eq(progressReports.patientId, patientId),
          eq(progressReports.id, reportId),
        ),
      )
      .limit(1);
    if (!rows[0]) throw new AppError("errors.notFound", 404);
    return rows[0];
  });
}
