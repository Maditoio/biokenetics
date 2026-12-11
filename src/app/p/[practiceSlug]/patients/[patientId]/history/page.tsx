import { workspacePage, can, missing } from "@/lib/page";
import { getPatient } from "@/lib/services/patients";
import { listHistory } from "@/lib/services/clinical";
import { PatientNav } from "@/components/patient-nav";
import { HistoryPanel } from "@/components/clinical-panels";
import { Restricted } from "@/components/ui";
import { translate } from "@/lib/i18n";

export default async function HistoryPage({ params }: { params: Promise<{ practiceSlug: string; patientId: string }> }) {
  const { practiceSlug, patientId } = await params;
  const { workspace, messages } = await workspacePage(practiceSlug);
  if (!can(workspace, "history.read")) {
    return <Restricted title={translate(messages, "common.restrictedTitle")} lead={translate(messages, "common.restrictedLead")} />;
  }
  try {
    await getPatient(workspace, patientId);
  } catch (error) {
    missing(error);
  }
  const versions = await listHistory(workspace, patientId);
  return (
    <>
      <PatientNav workspace={workspace} patientId={patientId} messages={messages} current="history" />
      <HistoryPanel
        slug={workspace.slug}
        patientId={patientId}
        canCreate={can(workspace, "history.create")}
        versions={versions.map((row) => ({
          id: row.id,
          versionNumber: row.versionNumber,
          payload: row.payload as Record<string, string>,
          createdAt: row.createdAt.toISOString(),
        }))}
      />
    </>
  );
}
