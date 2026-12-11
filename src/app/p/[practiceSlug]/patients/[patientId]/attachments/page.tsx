import { workspacePage, can, missing } from "@/lib/page";
import { getPatient } from "@/lib/services/patients";
import { listAttachments } from "@/lib/services/attachments";
import { PatientNav } from "@/components/patient-nav";
import { AttachmentsPanel } from "@/components/records-panels";
import { Restricted } from "@/components/ui";
import { translate } from "@/lib/i18n";

export default async function AttachmentsPage({ params }: { params: Promise<{ practiceSlug: string; patientId: string }> }) {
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
  const rows = await listAttachments(workspace, patientId);
  return (
    <>
      <PatientNav workspace={workspace} patientId={patientId} messages={messages} current="attachments" />
      <AttachmentsPanel
        slug={workspace.slug}
        patientId={patientId}
        canUpload={can(workspace, "history.upload")}
        canDownload={can(workspace, "history.download")}
        rows={rows.map((row) => ({ id: row.id, originalName: row.originalName, status: row.status, contentType: row.contentType }))}
      />
    </>
  );
}
