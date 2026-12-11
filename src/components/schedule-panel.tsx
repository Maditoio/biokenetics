"use client";

import Link from "next/link";
import { useState } from "react";
import { Drawer } from "./drawer";
import { ActionForm, Field, Area } from "./action-form";
import { ActionNotice, useActionNotice } from "./action-notice";
import { useMessages, useT } from "./messages";
import { StatusPill } from "./ui";
import { PatientPicker } from "./patient-picker";
import {
  appointmentStatusAction,
  createAppointmentAction,
  deleteAppointmentAction,
  sendReminderAction,
  updateAppointmentAction,
} from "@/app/actions";

type AppointmentRow = {
  id: string;
  patientId: string;
  practitionerId: string | null;
  startsAt: string;
  endsAt: string;
  startsLocal: string;
  endsLocal: string;
  day: string;
  startsLabel: string;
  type: string;
  status: string;
  reason: string;
  notes: string;
  version: number;
  fileId: string;
  firstName: string;
  surname: string;
};

export function SchedulePanel({
  slug,
  view,
  rows,
  days,
  dayLabels,
  week,
  previousWeek,
  nextWeek,
  canSelectPatient,
  practitioners,
  canCreate,
  canEdit,
  canCancel,
  canDelete,
  canStartTreatment,
  canRemind,
  filters,
}: {
  slug: string;
  view: "calendar" | "list";
  rows: AppointmentRow[];
  days: string[];
  dayLabels: string[];
  week: string;
  previousWeek: string;
  nextWeek: string;
  canSelectPatient: boolean;
  practitioners: { id: string; name: string }[];
  canCreate: boolean;
  canEdit: boolean;
  canCancel: boolean;
  canDelete: boolean;
  canStartTreatment: boolean;
  canRemind: boolean;
  filters: { status: string; practitionerId: string; from: string; to: string };
}) {
  const t = useT();
  const messages = useMessages();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<AppointmentRow | null>(null);
  const [cancelId, setCancelId] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const { notice, busy, run } = useActionNotice();

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">{t("schedule.title")}</h1>
          <p className="page-lead">{t("schedule.lead")}</p>
        </div>
        {canCreate ? (
          <button className="btn btn-primary" type="button" onClick={() => { setEditing(null); setOpen(true); }}>
            {t("schedule.book")}
          </button>
        ) : null}
      </div>
      <ActionNotice notice={notice} />
      <div className="row">
        <div className="segmented">
          <Link className={view === "calendar" ? "active" : ""} href={`/p/${slug}/schedule?view=calendar&week=${week}`}>
            {t("schedule.calendar")}
          </Link>
          <Link className={view === "list" ? "active" : ""} href={`/p/${slug}/schedule?view=list`}>
            {t("schedule.list")}
          </Link>
        </div>
        {view === "calendar" ? (
          <div className="row">
            <Link className="btn btn-secondary btn-sm" href={`/p/${slug}/schedule?view=calendar&week=${previousWeek}`}>
              {t("common.previous")}
            </Link>
            <span className="muted">{week}</span>
            <Link className="btn btn-secondary btn-sm" href={`/p/${slug}/schedule?view=calendar&week=${nextWeek}`}>
              {t("common.next")}
            </Link>
          </div>
        ) : null}
      </div>
      <form className="table-toolbar" method="get">
        <input type="hidden" name="view" value={view} />
        <input type="hidden" name="week" value={week} />
        <input className="input" type="date" name="from" defaultValue={filters.from} aria-label={t("schedule.from")} />
        <input className="input" type="date" name="to" defaultValue={filters.to} aria-label={t("schedule.to")} />
        <select className="select" name="status" defaultValue={filters.status} aria-label={t("common.status")} style={{ width: 180 }}>
          <option value="">{t("common.all")}</option>
          <option value="booked">{t("status.booked")}</option>
          <option value="attended">{t("status.attended")}</option>
          <option value="cancelled">{t("status.cancelled")}</option>
          <option value="did_not_attend">{t("status.did_not_attend")}</option>
        </select>
        <select className="select" name="practitionerId" defaultValue={filters.practitionerId} aria-label={t("schedule.practitioner")} style={{ width: 200 }}>
          <option value="">{t("common.all")}</option>
          {practitioners.map((person) => (
            <option key={person.id} value={person.id}>
              {person.name}
            </option>
          ))}
        </select>
        <button className="btn btn-secondary" type="submit">
          {t("common.filter")}
        </button>
      </form>
      {view === "calendar" ? (
        <div className="calendar">
          {days.map((day, index) => (
            <div key={day} className="calendar-day">
              <span className="calendar-day-label">{dayLabels[index] ?? day}</span>
              {rows
                .filter((row) => row.day === day)
                .map((row) => (
                  <button key={row.id} type="button" className={`calendar-event calendar-${row.status}`} onClick={() => { setEditing(row); setOpen(true); }}>
                    <span>{row.startsLocal.slice(11)}</span>
                    <span>{row.firstName}</span>
                    <span className="muted">{row.fileId}</span>
                  </button>
                ))}
              {rows.filter((row) => row.day === day).length === 0 ? <span className="muted">{t("schedule.none")}</span> : null}
            </div>
          ))}
        </div>
      ) : rows.length === 0 ? (
        <div className="empty-state card">
          <h2 className="heading">{t("schedule.empty")}</h2>
        </div>
      ) : (
        <div className="table-card">
          <table className="data-table">
            <thead>
              <tr>
                <th>{t("common.patient")}</th>
                <th>{t("common.fileId")}</th>
                <th>{t("schedule.start")}</th>
                <th>{t("common.status")}</th>
                <th>{t("common.actions")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td>
                    {row.firstName} {row.surname}
                  </td>
                  <td>{row.fileId}</td>
                  <td>{row.startsLabel}</td>
                  <td>
                    <StatusPill status={row.status} messages={messages} />
                  </td>
                  <td>
                    <div className="row">
                      {canEdit ? (
                        <button className="btn btn-ghost btn-sm" type="button" onClick={() => { setEditing(row); setOpen(true); }}>
                          {t("common.edit")}
                        </button>
                      ) : null}
                      {canEdit && row.status === "booked" ? (
                        <button className="btn btn-ghost btn-sm" type="button" disabled={busy} onClick={() => run(() => appointmentStatusAction(slug, row.id, "attended"))}>
                          {t("schedule.attend")}
                        </button>
                      ) : null}
                      {canEdit && row.status === "booked" ? (
                        <button className="btn btn-ghost btn-sm" type="button" disabled={busy} onClick={() => run(() => appointmentStatusAction(slug, row.id, "did_not_attend"))}>
                          {t("schedule.dna")}
                        </button>
                      ) : null}
                      {canRemind && row.status === "booked" ? (
                        <button className="btn btn-ghost btn-sm" type="button" disabled={busy} onClick={() => run(() => sendReminderAction(slug, row.id))}>
                          {t("whatsapp.sendReminder")}
                        </button>
                      ) : null}
                      {canCancel && row.status === "booked" ? (
                        <button className="btn btn-ghost btn-sm" type="button" onClick={() => setCancelId(row.id)}>
                          {t("schedule.cancel")}
                        </button>
                      ) : null}
                      {canStartTreatment && row.status === "attended" ? (
                        <Link className="btn btn-secondary btn-sm" href={`/p/${slug}/patients/${row.patientId}/sessions?appointmentId=${row.id}`}>
                          {t("schedule.startTreatment")}
                        </Link>
                      ) : null}
                      {canDelete && row.status === "draft" ? (
                        <button className="btn btn-ghost btn-sm" type="button" disabled={busy} onClick={() => run(() => deleteAppointmentAction(slug, row.id))}>
                          {t("schedule.deleteDraft")}
                        </button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Drawer open={open} title={editing ? t("schedule.edit") : t("schedule.book")} onClose={() => { setOpen(false); setDirty(false); }} dirty={dirty}>
        <ActionForm
          action={(form) => (editing ? updateAppointmentAction(slug, editing.id, form) : createAppointmentAction(slug, form))}
          submitLabel={t("common.save")}
          onDirty={() => setDirty(true)}
          onSuccess={() => { setOpen(false); setEditing(null); setDirty(false); }}
        >
          {editing ? <input type="hidden" name="version" value={editing.version} /> : null}
          {canSelectPatient ? (
            <PatientPicker
              key={`${open}-${editing?.id ?? "new"}`}
              slug={slug}
              selected={
                editing
                  ? {
                      id: editing.patientId,
                      fileId: editing.fileId,
                      firstName: editing.firstName,
                      surname: editing.surname,
                    }
                  : null
              }
            />
          ) : null}
          <div className="field">
            <label htmlFor="practitionerId">{t("schedule.practitioner")}</label>
            <select className="select" id="practitionerId" name="practitionerId" defaultValue={editing?.practitionerId ?? ""}>
              <option value="">{t("schedule.unassigned")}</option>
              {practitioners.map((person) => (
                <option key={person.id} value={person.id}>
                  {person.name}
                </option>
              ))}
            </select>
          </div>
          <Field label={t("schedule.start")} name="startsAt" type="datetime-local" defaultValue={editing?.startsLocal} required />
          <Field label={t("schedule.end")} name="endsAt" type="datetime-local" defaultValue={editing?.endsLocal} required />
          <div className="field">
            <label htmlFor="type">{t("schedule.type")}</label>
            <select className="select" id="type" name="type" defaultValue={editing?.type ?? "treatment"}>
              <option value="assessment">{t("schedule.typeAssessment")}</option>
              <option value="treatment">{t("schedule.typeTreatment")}</option>
              <option value="review">{t("schedule.typeReview")}</option>
              <option value="other">{t("schedule.typeOther")}</option>
            </select>
          </div>
          <Field label={t("schedule.reason")} name="reason" defaultValue={editing?.reason} />
          <Area label={t("schedule.notes")} name="notes" defaultValue={editing?.notes} />
          <label className="row">
            <input className="check" type="checkbox" name="overlapOverride" />
            {t("schedule.override")}
          </label>
        </ActionForm>
      </Drawer>
      <Drawer open={Boolean(cancelId)} title={t("schedule.cancel")} onClose={() => setCancelId(null)} dirty={dirty}>
        <ActionForm action={(form) => appointmentStatusAction(slug, cancelId ?? "", "cancelled", form)} submitLabel={t("common.confirm")} onDirty={() => setDirty(true)} onSuccess={() => { setCancelId(null); setDirty(false); }}>
          <Area label={t("schedule.cancelReason")} name="reason" />
        </ActionForm>
      </Drawer>
    </>
  );
}
