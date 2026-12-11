import { workspacePage, can, missing } from "@/lib/page";
import { getReport } from "@/lib/services/reports";
import { getPatient } from "@/lib/services/patients";
import { getSettings } from "@/lib/services/admin";
import { PatientNav } from "@/components/patient-nav";
import { ReportEditor } from "@/components/report-editor";
import { Restricted } from "@/components/ui";
import { translate } from "@/lib/i18n";

export default async function ReportPage({
  params,
}: {
  params: Promise<{ practiceSlug: string; patientId: string; reportId: string }>;
}) {
  const { practiceSlug, patientId, reportId } = await params;
  const { workspace, messages } = await workspacePage(practiceSlug);
  if (!can(workspace, "reports.read") || !can(workspace, "care.read")) {
    return <Restricted title={translate(messages, "common.restrictedTitle")} lead={translate(messages, "common.restrictedLead")} />;
  }
  let report;
  let patient;
  try {
    report = await getReport(workspace, patientId, reportId);
    patient = await getPatient(workspace, patientId);
  } catch (error) {
    missing(error);
  }
  const settings = await getSettings(workspace);
  return (
    <>
      <PatientNav workspace={workspace} patientId={patientId} messages={messages} current="reports" />
      <ReportEditor
        slug={workspace.slug}
        patientId={patientId}
        canGenerate={can(workspace, "reports.generate")}
        canExport={can(workspace, "reports.export")}
        practice={{
          displayName: settings?.displayName ?? workspace.displayName,
          address: settings?.address ?? "",
          phone: settings?.phone ?? "",
          email: settings?.email ?? "",
          footer: settings?.invoiceFooter ?? "",
        }}
        patient={{ fileId: patient.fileId, firstName: patient.firstName, surname: patient.surname }}
        report={{
          id: report.id,
          status: report.status,
          baseline: report.baseline,
          treatment: report.treatment,
          findings: report.findings,
          progress: report.progress,
          recommendations: report.recommendations,
          clinicianName: report.clinicianName,
          version: report.version,
          periodStart: String(report.periodStart),
          periodEnd: String(report.periodEnd),
        }}
      />
    </>
  );
}
