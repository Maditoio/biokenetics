import { workspacePage, can, missing } from "@/lib/page";
import { getPatient } from "@/lib/services/patients";
import { listSessions } from "@/lib/services/clinical";
import { getAppointment } from "@/lib/services/schedule";
import { PatientNav } from "@/components/patient-nav";
import { SessionPanel } from "@/components/care-panels";
import { Restricted } from "@/components/ui";
import { translate } from "@/lib/i18n";
import { weekdayName } from "@/lib/format";
import { zonedDate, zonedTime } from "@/lib/timezone";

export default async function SessionsPage({
  params,
  searchParams,
}: {
  params: Promise<{ practiceSlug: string; patientId: string }>;
  searchParams: Promise<{ appointmentId?: string }>;
}) {
  const { practiceSlug, patientId } = await params;
  const query = await searchParams;
  const { workspace, prefs, messages } = await workspacePage(practiceSlug);
  if (!can(workspace, "care.read")) {
    return <Restricted title={translate(messages, "common.restrictedTitle")} lead={translate(messages, "common.restrictedLead")} />;
  }
  try {
    await getPatient(workspace, patientId);
  } catch (error) {
    missing(error);
  }
  const rows = await listSessions(workspace, patientId);
  let preset: { appointmentId: string; careDate: string; startTime: string; endTime: string; treatedCondition: string } | undefined;
  if (query.appointmentId && can(workspace, "appointments.read")) {
    try {
      const appointment = await getAppointment(workspace, query.appointmentId);
      if (appointment.patientId === patientId && appointment.status === "attended") {
        preset = {
          appointmentId: appointment.id,
          careDate: zonedDate(appointment.startsAt, workspace.timezone),
          startTime: zonedTime(appointment.startsAt, workspace.timezone),
          endTime: zonedTime(appointment.endsAt, workspace.timezone),
          treatedCondition: appointment.reason,
        };
      }
    } catch {
      preset = undefined;
    }
  }
  return (
    <>
      <PatientNav workspace={workspace} patientId={patientId} messages={messages} current="sessions" />
      <SessionPanel
        slug={workspace.slug}
        patientId={patientId}
        canCreate={can(workspace, "care.create")}
        canEdit={can(workspace, "care.edit_draft")}
        canSign={can(workspace, "care.sign")}
        canAmend={can(workspace, "care.amend")}
        canDelete={can(workspace, "care.delete_draft")}
        preset={preset}
        rows={rows.map((row) => ({
          id: row.id,
          careDate: String(row.careDate),
          weekday: weekdayName(String(row.careDate), prefs.locale),
          startTime: row.startTime,
          endTime: row.endTime,
          treatedCondition: row.treatedCondition,
          interventions: row.interventions,
          dosage: row.dosage,
          activityKind: row.activityKind,
          tolerance: row.tolerance,
          painBefore: row.painBefore,
          painAfter: row.painAfter,
          adverseEvents: row.adverseEvents,
          nextRecommendations: row.nextRecommendations,
          status: row.status,
          version: row.version,
        }))}
      />
    </>
  );
}
