import Link from "next/link";
import { workspacePage, can, missing } from "@/lib/page";
import { getPatient } from "@/lib/services/patients";
import { listAppointments } from "@/lib/services/schedule";
import { PatientNav } from "@/components/patient-nav";
import { Restricted, StatusPill } from "@/components/ui";
import { translate } from "@/lib/i18n";
import { formatDateTime } from "@/lib/format";

export default async function PatientAppointmentsPage({ params }: { params: Promise<{ practiceSlug: string; patientId: string }> }) {
  const { practiceSlug, patientId } = await params;
  const { workspace, prefs, messages } = await workspacePage(practiceSlug);
  if (!can(workspace, "appointments.read")) {
    return <Restricted title={translate(messages, "common.restrictedTitle")} lead={translate(messages, "common.restrictedLead")} />;
  }
  try {
    await getPatient(workspace, patientId);
  } catch (error) {
    missing(error);
  }
  const rows = await listAppointments(workspace, { patientId });
  return (
    <>
      <PatientNav workspace={workspace} patientId={patientId} messages={messages} current="appointments" />
      <h1 className="page-title">{translate(messages, "patient.appointments")}</h1>
      <div className="stack">
        {rows.length === 0 ? <p className="muted">{translate(messages, "schedule.empty")}</p> : null}
        {rows.map((row) => (
          <article key={row.id} className="card-sm row">
            <span>{formatDateTime(row.startsAt, prefs.locale, workspace.timezone)}</span>
            <StatusPill status={row.status} messages={messages} />
            <span>{row.reason}</span>
            {row.status === "attended" && can(workspace, "care.create") ? (
              <Link href={`/p/${workspace.slug}/patients/${patientId}/sessions?appointmentId=${row.id}`}>{translate(messages, "schedule.startTreatment")}</Link>
            ) : null}
          </article>
        ))}
      </div>
    </>
  );
}
