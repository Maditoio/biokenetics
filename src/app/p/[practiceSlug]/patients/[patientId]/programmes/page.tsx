import { workspacePage, can, missing } from "@/lib/page";
import { getPatient } from "@/lib/services/patients";
import { listProgrammes } from "@/lib/services/clinical";
import { PatientNav } from "@/components/patient-nav";
import { ProgrammePanel } from "@/components/care-panels";
import { Restricted } from "@/components/ui";
import { translate } from "@/lib/i18n";

export default async function ProgrammesPage({ params }: { params: Promise<{ practiceSlug: string; patientId: string }> }) {
  const { practiceSlug, patientId } = await params;
  const { workspace, messages } = await workspacePage(practiceSlug);
  if (!can(workspace, "programmes.read")) {
    return <Restricted title={translate(messages, "common.restrictedTitle")} lead={translate(messages, "common.restrictedLead")} />;
  }
  try {
    await getPatient(workspace, patientId);
  } catch (error) {
    missing(error);
  }
  const programmes = await listProgrammes(workspace, patientId);
  return (
    <>
      <PatientNav workspace={workspace} patientId={patientId} messages={messages} current="programmes" />
      <ProgrammePanel
        slug={workspace.slug}
        patientId={patientId}
        canCreate={can(workspace, "programmes.create")}
        canEdit={can(workspace, "programmes.edit_draft")}
        canPublish={can(workspace, "programmes.publish")}
        canRetire={can(workspace, "programmes.retire")}
        canDelete={can(workspace, "programmes.delete_draft")}
        programmes={programmes.map((programme) => ({
          id: programme.id,
          name: programme.name,
          status: programme.status,
          versions: programme.versions.map((version) => ({
            id: version.id,
            versionNumber: version.versionNumber,
            status: version.status,
            issueDate: version.issueDate ? String(version.issueDate) : null,
            reviewDate: version.reviewDate ? String(version.reviewDate) : null,
            items: version.items.map((item) => ({
              id: item.id,
              name: item.name,
              setsReps: item.setsReps,
              frequency: item.frequency,
              resistance: item.resistance,
              instructions: item.instructions,
            })),
          })),
        }))}
      />
    </>
  );
}
