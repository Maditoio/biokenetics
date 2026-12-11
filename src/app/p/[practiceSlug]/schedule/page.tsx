import { workspacePage, can } from "@/lib/page";
import { listAppointments, listPractitioners } from "@/lib/services/schedule";
import { SchedulePanel } from "@/components/schedule-panel";
import { Restricted } from "@/components/ui";
import { translate } from "@/lib/i18n";
import { formatDate, formatDateTime, todayInZone, weekdayName } from "@/lib/format";
import { addDays, endOfZonedDay, startOfZonedDay, utcToZonedLocal, weekdayIndex, zonedDate } from "@/lib/timezone";

export default async function SchedulePage({
  params,
  searchParams,
}: {
  params: Promise<{ practiceSlug: string }>;
  searchParams: Promise<{ view?: string; status?: string; practitionerId?: string; from?: string; to?: string; week?: string }>;
}) {
  const { practiceSlug } = await params;
  const query = await searchParams;
  const { workspace, prefs, messages } = await workspacePage(practiceSlug);
  if (!can(workspace, "appointments.read")) {
    return <Restricted title={translate(messages, "common.restrictedTitle")} lead={translate(messages, "common.restrictedLead")} />;
  }
  const today = todayInZone(workspace.timezone);
  const requested = query.week && /^\d{4}-\d{2}-\d{2}$/.test(query.week) ? query.week : today;
  const weekday = weekdayIndex(requested);
  const week = addDays(requested, weekday === 0 ? -6 : 1 - weekday);
  const view = query.view === "list" ? "list" : "calendar";
  const from = query.from || (view === "calendar" ? week : "");
  const to = query.to || (view === "calendar" ? addDays(week, 6) : "");
  const rows = await listAppointments(workspace, {
    status: query.status || undefined,
    practitionerId: query.practitionerId || undefined,
    from: from ? startOfZonedDay(from, workspace.timezone).toISOString() : undefined,
    to: to ? endOfZonedDay(to, workspace.timezone).toISOString() : undefined,
  });
  const practitioners = await listPractitioners(workspace);
  const days = Array.from({ length: 7 }, (_, index) => addDays(week, index));
  return (
    <SchedulePanel
      slug={workspace.slug}
      view={view}
      days={days}
      dayLabels={days.map((day) => `${weekdayName(day, prefs.locale)} ${formatDate(day, prefs.locale, workspace.timezone)}`)}
      week={week}
      previousWeek={addDays(week, -7)}
      nextWeek={addDays(week, 7)}
      rows={rows.map((row) => ({
        id: row.id,
        patientId: row.patientId,
        practitionerId: row.practitionerId,
        startsAt: row.startsAt.toISOString(),
        endsAt: row.endsAt.toISOString(),
        startsLocal: utcToZonedLocal(row.startsAt, workspace.timezone),
        endsLocal: utcToZonedLocal(row.endsAt, workspace.timezone),
        day: zonedDate(row.startsAt, workspace.timezone),
        startsLabel: formatDateTime(row.startsAt, prefs.locale, workspace.timezone),
        type: row.type,
        status: row.status,
        reason: row.reason,
        notes: row.notes,
        version: row.version,
        fileId: row.fileId,
        firstName: row.firstName,
        surname: row.surname,
      }))}
      canSelectPatient={can(workspace, "patients.read")}
      practitioners={practitioners}
      canCreate={can(workspace, "appointments.create")}
      canEdit={can(workspace, "appointments.edit")}
      canCancel={can(workspace, "appointments.cancel")}
      canDelete={can(workspace, "appointments.delete_draft")}
      canStartTreatment={can(workspace, "care.create")}
      canRemind={can(workspace, "appointments.edit") || can(workspace, "appointments.create")}
      filters={{
        status: query.status ?? "",
        practitionerId: query.practitionerId ?? "",
        from: query.from ?? "",
        to: query.to ?? "",
      }}
    />
  );
}
