"use client";

import { ActionForm, Field, Area } from "./action-form";
import { ActionNotice, useActionNotice } from "./action-notice";
import { useMessages, useT } from "./messages";
import { StatusPill } from "./ui";
import { issueReportAction, updateReportAction } from "@/app/actions";

export function ReportEditor({
  slug,
  patientId,
  report,
  practice,
  patient,
  canGenerate,
  canExport,
}: {
  slug: string;
  patientId: string;
  report: {
    id: string;
    status: string;
    baseline: string;
    treatment: string;
    findings: string;
    progress: string;
    recommendations: string;
    clinicianName: string;
    version: number;
    periodStart: string;
    periodEnd: string;
  };
  practice: { displayName: string; address: string; phone: string; email: string; footer: string };
  patient: { fileId: string; firstName: string; surname: string };
  canGenerate: boolean;
  canExport: boolean;
}) {
  const t = useT();
  const messages = useMessages();
  const { notice, busy, run } = useActionNotice();
  const sections = [
    ["baseline", "report.baseline", report.baseline],
    ["treatment", "report.treatment", report.treatment],
    ["findings", "report.findings", report.findings],
    ["progress", "report.progress", report.progress],
    ["recommendations", "report.recommendations", report.recommendations],
  ] as const;
  const drafting = report.status === "draft" && canGenerate;

  return (
    <div className="stack">
      <div className="page-header no-print">
        <div>
          <h1 className="page-title">{t("report.preview")}</h1>
          <p className="page-lead">
            {t("report.period")}: {report.periodStart} – {report.periodEnd}
          </p>
        </div>
        <div className="row">
          <StatusPill status={report.status} messages={messages} />
          {drafting ? (
            <button className="btn btn-primary" type="button" disabled={busy} onClick={() => run(() => issueReportAction(slug, patientId, report.id))}>
              {t("report.issue")}
            </button>
          ) : null}
          {canExport ? (
            <a className="btn btn-secondary" href={`/reports/${report.id}/pdf?practice=${slug}`}>
              {t("report.download")}
            </a>
          ) : null}
          <button className="btn btn-ghost" type="button" onClick={() => window.print()}>
            {t("common.print")}
          </button>
        </div>
      </div>
      <ActionNotice notice={notice} />

      <div className={drafting ? "report-layout" : undefined}>
        {drafting ? (
          <div className="card no-print">
            <h2 className="heading">{t("report.editDraft")}</h2>
            <ActionForm action={(form) => updateReportAction(slug, patientId, report.id, form)} submitLabel={t("common.save")}>
              <input type="hidden" name="version" value={report.version} />
              <Area label={t("report.baseline")} name="baseline" defaultValue={report.baseline} />
              <Area label={t("report.treatment")} name="treatment" defaultValue={report.treatment} />
              <Area label={t("report.findings")} name="findings" defaultValue={report.findings} />
              <Area label={t("report.progress")} name="progress" defaultValue={report.progress} />
              <Area label={t("report.recommendations")} name="recommendations" defaultValue={report.recommendations} />
              <Field label={t("report.clinician")} name="clinicianName" defaultValue={report.clinicianName} />
            </ActionForm>
          </div>
        ) : null}

        <article className="report-document">
          <header className="report-letterhead">
            <p className="report-kicker">{t("report.documentTitle")}</p>
            <h2 className="report-practice">{practice.displayName}</h2>
            <p className="muted">{[practice.address, practice.phone, practice.email].filter(Boolean).join(" · ")}</p>
          </header>
          <dl className="report-meta">
            <div>
              <dt>{t("common.patient")}</dt>
              <dd>
                {patient.firstName} {patient.surname}
              </dd>
            </div>
            <div>
              <dt>{t("common.fileId")}</dt>
              <dd>{patient.fileId}</dd>
            </div>
            <div>
              <dt>{t("report.period")}</dt>
              <dd>
                {report.periodStart} – {report.periodEnd}
              </dd>
            </div>
            <div>
              <dt>{t("report.clinician")}</dt>
              <dd>{report.clinicianName}</dd>
            </div>
          </dl>
          <div className="stack">
            {sections.map(([key, label, value]) => (
              <section key={key} className="report-section">
                <h3>{t(label)}</h3>
                <p>{value || t("report.emptySection")}</p>
              </section>
            ))}
          </div>
          {practice.footer ? <footer className="report-footer">{practice.footer}</footer> : null}
        </article>
      </div>
    </div>
  );
}
