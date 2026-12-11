import { workspacePage, can, missing } from "@/lib/page";
import { getPatient } from "@/lib/services/patients";
import { listAssessments } from "@/lib/services/clinical";
import { PatientNav } from "@/components/patient-nav";
import { AssessmentPanel } from "@/components/clinical-panels";
import { Restricted } from "@/components/ui";
import { translate } from "@/lib/i18n";

export default async function AssessmentsPage({ params }: { params: Promise<{ practiceSlug: string; patientId: string }> }) {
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
  const rows = await listAssessments(workspace, patientId);
  return (
    <>
      <PatientNav workspace={workspace} patientId={patientId} messages={messages} current="assessments" />
      <AssessmentPanel
        slug={workspace.slug}
        patientId={patientId}
        canCreate={can(workspace, "care.create")}
        canEdit={can(workspace, "care.edit_draft")}
        canSign={can(workspace, "care.sign")}
        canAmend={can(workspace, "care.amend")}
        canDelete={can(workspace, "care.delete_draft")}
        rows={rows.map((row) => ({
          id: row.id,
          careDate: String(row.careDate),
          status: row.status,
          version: row.version,
          payload: row.payload as Record<string, string>,
        }))}
      />
    </>
  );
}
