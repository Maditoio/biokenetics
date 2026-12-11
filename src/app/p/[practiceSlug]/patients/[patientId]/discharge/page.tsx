import { workspacePage, can, missing } from "@/lib/page";
import { getPatient } from "@/lib/services/patients";
import { listDischarges } from "@/lib/services/clinical";
import { PatientNav } from "@/components/patient-nav";
import { DischargePanel } from "@/components/care-panels";
import { Restricted } from "@/components/ui";
import { translate } from "@/lib/i18n";

export default async function DischargePage({ params }: { params: Promise<{ practiceSlug: string; patientId: string }> }) {
  const { practiceSlug, patientId } = await params;
  const { workspace, messages } = await workspacePage(practiceSlug);
  if (!can(workspace, "care.read")) {
    return <Restricted title={translate(messages, "common.restrictedTitle")} lead={translate(messages, "common.restrictedLead")} />;
  }
  try {
    await getPatient(workspace, patientId);
  } catch (error) {
    missing(error);
  }
  const rows = await listDischarges(workspace, patientId);
  return (
    <>
      <PatientNav workspace={workspace} patientId={patientId} messages={messages} current="discharge" />
      <DischargePanel
        slug={workspace.slug}
        patientId={patientId}
        canCreate={can(workspace, "care.create")}
        canReopen={can(workspace, "care.amend")}
        rows={rows.map((row) => ({
          id: row.id,
          careDate: String(row.careDate),
          status: row.status,
          goalOutcomes: row.goalOutcomes,
          recommendations: row.recommendations,
          followUp: row.followUp,
          recordStatus: row.recordStatus,
          reopenReason: row.reopenReason,
        }))}
      />
    </>
  );
}
