import { workspacePage, can, missing } from "@/lib/page";
import { getPatient } from "@/lib/services/patients";
import { listReports } from "@/lib/services/reports";
import { PatientNav } from "@/components/patient-nav";
import { ReportsPanel } from "@/components/records-panels";
import { Restricted } from "@/components/ui";
import { translate } from "@/lib/i18n";

export default async function ReportsPage({ params }: { params: Promise<{ practiceSlug: string; patientId: string }> }) {
  const { practiceSlug, patientId } = await params;
  const { workspace, messages } = await workspacePage(practiceSlug);
  if (!can(workspace, "reports.read") || !can(workspace, "care.read")) {
    return <Restricted title={translate(messages, "common.restrictedTitle")} lead={translate(messages, "common.restrictedLead")} />;
  }
  try {
    await getPatient(workspace, patientId);
  } catch (error) {
    missing(error);
  }
  const rows = await listReports(workspace, patientId);
  return (
    <>
      <PatientNav workspace={workspace} patientId={patientId} messages={messages} current="reports" />
      <ReportsPanel
        slug={workspace.slug}
        patientId={patientId}
        canGenerate={can(workspace, "reports.generate")}
        rows={rows.map((row) => ({
          id: row.id,
          periodStart: String(row.periodStart),
          periodEnd: String(row.periodEnd),
          status: row.status,
        }))}
      />
    </>
  );
}
