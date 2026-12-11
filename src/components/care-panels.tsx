"use client";

import { useState } from "react";
import { Drawer } from "./drawer";
import { ActionForm, Field, Area } from "./action-form";
import { useMessages, useT } from "./messages";
import { StatusPill } from "./ui";
import {
  amendReassessmentAction,
  amendSessionAction,
  createDischargeAction,
  createProgrammeAction,
  createReassessmentAction,
  updateReassessmentAction,
  createSessionAction,
  deleteProgrammeAction,
  deleteSessionAction,
  publishProgrammeAction,
  reopenDischargeAction,
  retireProgrammeAction,
  reviseProgrammeAction,
  signReassessmentAction,
  signSessionAction,
  updateSessionAction,
} from "@/app/actions";

export function SessionPanel({
  slug,
  patientId,
  rows,
  canCreate,
  canEdit,
  canSign,
  canAmend,
  canDelete,
  preset,
}: {
  slug: string;
  patientId: string;
  rows: {
    id: string;
    careDate: string;
    weekday: string;
    startTime: string;
    endTime: string;
    treatedCondition: string;
    interventions: string;
    dosage: string;
    activityKind: string;
    tolerance: string;
    painBefore: string;
    painAfter: string;
    adverseEvents: string;
    nextRecommendations: string;
    status: string;
    version: number;
  }[];
  canCreate: boolean;
  canEdit: boolean;
  canSign: boolean;
  canAmend: boolean;
  canDelete: boolean;
  preset?: { appointmentId: string; careDate: string; startTime: string; endTime: string; treatedCondition: string };
}) {
  const t = useT();
  const messages = useMessages();
  const [open, setOpen] = useState(Boolean(preset));
  const [editing, setEditing] = useState<(typeof rows)[number] | null>(null);
  const [dirty, setDirty] = useState(false);
  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1 className="page-title">{t("session.title")}</h1>
          <p className="page-lead">{t("session.lead")}</p>
        </div>
        {canCreate ? (
          <button className="btn btn-primary" type="button" onClick={() => { setEditing(null); setOpen(true); }}>
            {t("session.create")}
          </button>
        ) : null}
      </div>
      {rows.length === 0 ? <p className="muted">{t("session.empty")}</p> : null}
      {rows.map((row) => (
        <article key={row.id} className="card stack">
          <div className="row">
            <strong>{row.careDate}</strong>
            <span className="muted">{row.weekday}</span>
            <StatusPill status={row.status} messages={messages} />
            <span className="tag tag-teal">{row.activityKind === "planned" ? t("session.planned") : t("session.performed")}</span>
          </div>
          <p>{row.treatedCondition}</p>
          <p>{row.interventions}</p>
          <p className="muted">{row.dosage}</p>
          <div className="row">
            {canEdit && row.status === "draft" ? <button className="btn btn-secondary btn-sm" type="button" onClick={() => { setEditing(row); setOpen(true); }}>{t("common.edit")}</button> : null}
            {canSign && row.status === "draft" ? <button className="btn btn-primary btn-sm" type="button" onClick={() => signSessionAction(slug, patientId, row.id)}>{t("common.sign")}</button> : null}
            {canAmend && row.status === "signed" ? <button className="btn btn-secondary btn-sm" type="button" onClick={() => { setEditing(row); setOpen(true); }}>{t("common.amend")}</button> : null}
            {canDelete && row.status === "draft" ? <button className="btn btn-ghost btn-sm" type="button" onClick={() => deleteSessionAction(slug, patientId, row.id)}>{t("common.delete")}</button> : null}
          </div>
        </article>
      ))}
      <Drawer open={open} title={t("session.create")} onClose={() => { setOpen(false); setDirty(false); }} dirty={dirty} wide>
        <ActionForm
          action={(form) => {
            if (!editing) return createSessionAction(slug, patientId, form);
            if (editing.status === "signed") return amendSessionAction(slug, patientId, editing.id, form);
            return updateSessionAction(slug, patientId, editing.id, form);
          }}
          submitLabel={t("common.save")}
          onDirty={() => setDirty(true)} onSuccess={() => { setOpen(false); setEditing(null); setDirty(false); }}
        >
          {preset ? <input type="hidden" name="appointmentId" value={preset.appointmentId} /> : null}
          {editing ? <input type="hidden" name="version" value={editing.version} /> : null}
          {editing?.status === "signed" ? <Area label={t("common.amendReason")} name="reason" /> : null}
          <Field label={t("session.careDate")} name="careDate" type="date" defaultValue={editing?.careDate ?? preset?.careDate} required />
          <Field label={t("session.start")} name="startTime" type="time" defaultValue={editing?.startTime ?? preset?.startTime} />
          <Field label={t("session.end")} name="endTime" type="time" defaultValue={editing?.endTime ?? preset?.endTime} />
          <Field label={t("session.condition")} name="treatedCondition" defaultValue={editing?.treatedCondition ?? preset?.treatedCondition} />
          <div className="field">
            <label htmlFor="activityKind">{t("session.performed")}</label>
            <select className="select" id="activityKind" name="activityKind" defaultValue={editing?.activityKind ?? "performed"}>
              <option value="performed">{t("session.performed")}</option>
              <option value="planned">{t("session.planned")}</option>
            </select>
          </div>
          <Area label={t("session.interventions")} name="interventions" defaultValue={editing?.interventions} />
          <Area label={t("session.dosage")} name="dosage" defaultValue={editing?.dosage} />
          <Area label={t("session.tolerance")} name="tolerance" defaultValue={editing?.tolerance} />
          <Field label={t("session.painBefore")} name="painBefore" defaultValue={editing?.painBefore} />
          <Field label={t("session.painAfter")} name="painAfter" defaultValue={editing?.painAfter} />
          <Area label={t("session.adverse")} name="adverseEvents" defaultValue={editing?.adverseEvents} />
          <Area label={t("session.next")} name="nextRecommendations" defaultValue={editing?.nextRecommendations} />
        </ActionForm>
      </Drawer>
    </div>
  );
}

function ItemFields() {
  const t = useT();
  return (
    <div className="stack">
      <Field label={t("programme.exercise")} name="itemName" />
      <Field label={t("programme.description")} name="itemDescription" />
      <Field label={t("programme.sets")} name="itemSets" />
      <Field label={t("programme.frequency")} name="itemFrequency" />
      <Field label={t("programme.resistance")} name="itemResistance" />
      <Field label={t("programme.instructions")} name="itemInstructions" />
      <Field label={t("programme.precautions")} name="itemPrecautions" />
    </div>
  );
}

export function ProgrammePanel({
  slug,
  patientId,
  programmes,
  canCreate,
  canEdit,
  canPublish,
  canRetire,
  canDelete,
}: {
  slug: string;
  patientId: string;
  programmes: {
    id: string;
    name: string;
    status: string;
    versions: {
      id: string;
      versionNumber: number;
      status: string;
      issueDate: string | null;
      reviewDate: string | null;
      items: { id: string; name: string; setsReps: string; frequency: string; resistance: string; instructions: string }[];
    }[];
  }[];
  canCreate: boolean;
  canEdit: boolean;
  canPublish: boolean;
  canRetire: boolean;
  canDelete: boolean;
}) {
  const t = useT();
  const messages = useMessages();
  const [open, setOpen] = useState(false);
  const [reviseId, setReviseId] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1 className="page-title">{t("programme.title")}</h1>
          <p className="page-lead">{t("programme.lead")}</p>
        </div>
        {canCreate ? (
          <button className="btn btn-primary" type="button" onClick={() => { setReviseId(null); setOpen(true); }}>
            {t("programme.create")}
          </button>
        ) : null}
      </div>
      {programmes.length === 0 ? <p className="muted">{t("programme.empty")}</p> : null}
      {programmes.map((programme) => (
        <article key={programme.id} className="card stack">
          <div className="row">
            <h2 className="subheading">{programme.name}</h2>
            <StatusPill status={programme.status} messages={messages} />
          </div>
          {programme.versions.map((version) => (
            <div key={version.id} className="stack">
              <div className="row">
                <span>{t("programme.versionLabel", { version: version.versionNumber })}</span>
                <StatusPill status={version.status} messages={messages} />
                {canPublish && version.status === "draft" ? (
                  <button className="btn btn-primary btn-sm" type="button" onClick={() => publishProgrammeAction(slug, patientId, programme.id, version.id)}>
                    {t("programme.publish")}
                  </button>
                ) : null}
              </div>
              {version.items.map((item) => (
                <p key={item.id}>
                  {item.name} · {item.setsReps} · {item.frequency} · {item.resistance}
                </p>
              ))}
            </div>
          ))}
          <div className="row">
            {canEdit && programme.status !== "retired" ? (
              <button className="btn btn-secondary btn-sm" type="button" onClick={() => { setReviseId(programme.id); setOpen(true); }}>
                {t("programme.revise")}
              </button>
            ) : null}
            {canRetire && programme.status === "published" ? (
              <button className="btn btn-secondary btn-sm" type="button" onClick={() => retireProgrammeAction(slug, patientId, programme.id)}>
                {t("programme.retire")}
              </button>
            ) : null}
            {canDelete && programme.status === "draft" ? (
              <button className="btn btn-ghost btn-sm" type="button" onClick={() => deleteProgrammeAction(slug, patientId, programme.id)}>
                {t("common.delete")}
              </button>
            ) : null}
          </div>
        </article>
      ))}
      <Drawer open={open} title={reviseId ? t("programme.revise") : t("programme.create")} onClose={() => { setOpen(false); setDirty(false); }} dirty={dirty} wide>
        <ActionForm
          action={(form) => (reviseId ? reviseProgrammeAction(slug, patientId, reviseId, form) : createProgrammeAction(slug, patientId, form))}
          submitLabel={t("common.save")}
          onDirty={() => setDirty(true)} onSuccess={() => { setOpen(false); setDirty(false); }}
        >
          {!reviseId ? <Field label={t("programme.name")} name="name" required /> : null}
          <Field label={t("programme.issueDate")} name="issueDate" type="date" />
          <Field label={t("programme.reviewDate")} name="reviewDate" type="date" />
          <ItemFields />
          <ItemFields />
          <ItemFields />
        </ActionForm>
      </Drawer>
    </div>
  );
}

const reassessmentFields = [
  ["pain", "reassessment.pain"],
  ["rom", "reassessment.rom"],
  ["strength", "reassessment.strength"],
  ["balance", "reassessment.balance"],
  ["functional", "reassessment.functional"],
  ["cardio", "reassessment.cardio"],
  ["anthropometrics", "reassessment.anthropometrics"],
  ["outcomes", "reassessment.outcomes"],
  ["reported", "reassessment.reported"],
  ["interpretation", "reassessment.interpretation"],
  ["progress", "reassessment.progress"],
  ["remaining", "reassessment.remaining"],
  ["plan", "reassessment.plan"],
] as const;

export function ReassessmentPanel({
  slug,
  patientId,
  rows,
  canCreate,
  canEdit,
  canSign,
  canAmend,
}: {
  slug: string;
  patientId: string;
  rows: { id: string; careDate: string; status: string; version: number; payload: Record<string, unknown> }[];
  canCreate: boolean;
  canEdit: boolean;
  canSign: boolean;
  canAmend: boolean;
}) {
  const t = useT();
  const messages = useMessages();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<(typeof rows)[number] | null>(null);
  const [dirty, setDirty] = useState(false);
  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1 className="page-title">{t("reassessment.title")}</h1>
          <p className="page-lead">{t("reassessment.lead")}</p>
        </div>
        {canCreate ? (
          <button className="btn btn-primary" type="button" onClick={() => { setEditing(null); setOpen(true); }}>
            {t("reassessment.create")}
          </button>
        ) : null}
      </div>
      {rows.length === 0 ? <p className="muted">{t("reassessment.empty")}</p> : null}
      {rows.map((row) => (
        <article key={row.id} className="card stack">
          <div className="row">
            <strong>{row.careDate}</strong>
            <StatusPill status={row.status} messages={messages} />
          </div>
          {reassessmentFields.map(([key, label]) =>
            row.payload[key] ? (
              <p key={key}>
                <strong>{t(label)}: </strong>
                {String(row.payload[key])}
              </p>
            ) : null,
          )}
          <div className="row">
            {canEdit && row.status === "draft" ? <button className="btn btn-secondary btn-sm" type="button" onClick={() => { setEditing(row); setOpen(true); }}>{t("common.edit")}</button> : null}
            {canSign && row.status === "draft" ? <button className="btn btn-primary btn-sm" type="button" onClick={() => signReassessmentAction(slug, patientId, row.id)}>{t("common.sign")}</button> : null}
            {canAmend && row.status === "signed" ? <button className="btn btn-secondary btn-sm" type="button" onClick={() => { setEditing(row); setOpen(true); }}>{t("common.amend")}</button> : null}
          </div>
        </article>
      ))}
      <Drawer
        open={open}
        title={editing ? (editing.status === "signed" ? t("common.amend") : t("common.edit")) : t("reassessment.create")}
        onClose={() => { setOpen(false); setDirty(false); }}
        dirty={dirty}
        wide
      >
        <ActionForm
          action={(form) => {
            if (!editing) return createReassessmentAction(slug, patientId, form);
            if (editing.status === "signed") return amendReassessmentAction(slug, patientId, editing.id, form);
            return updateReassessmentAction(slug, patientId, editing.id, form);
          }}
          submitLabel={t("common.save")}
          onDirty={() => setDirty(true)} onSuccess={() => { setOpen(false); setEditing(null); setDirty(false); }}
        >
          <Field label={t("reassessment.careDate")} name="careDate" type="date" defaultValue={editing?.careDate} required />
          {editing ? <input type="hidden" name="version" value={editing.version} /> : null}
          {editing?.status === "signed" ? <Area label={t("common.amendReason")} name="reason" /> : null}
          {reassessmentFields.map(([key, label]) => (
            <Area key={key} label={t(label)} name={key} defaultValue={editing ? String(editing.payload[key] ?? "") : ""} />
          ))}
          <Field label={t("reassessment.measureName")} name="measureName" />
          <Field label={t("reassessment.measureValue")} name="measureValue" />
          <Field label={t("reassessment.measureUnit")} name="measureUnit" />
          <Field label={t("reassessment.measureSide")} name="measureSide" />
        </ActionForm>
      </Drawer>
    </div>
  );
}

export function DischargePanel({
  slug,
  patientId,
  rows,
  canCreate,
  canReopen,
}: {
  slug: string;
  patientId: string;
  rows: { id: string; careDate: string; status: string; goalOutcomes: string; recommendations: string; followUp: string; recordStatus: string; reopenReason: string | null }[];
  canCreate: boolean;
  canReopen: boolean;
}) {
  const t = useT();
  const messages = useMessages();
  const [open, setOpen] = useState(false);
  const [reopenId, setReopenId] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1 className="page-title">{t("discharge.title")}</h1>
          <p className="page-lead">{t("discharge.lead")}</p>
        </div>
        {canCreate ? (
          <button className="btn btn-primary" type="button" onClick={() => setOpen(true)}>
            {t("discharge.create")}
          </button>
        ) : null}
      </div>
      {rows.length === 0 ? <p className="muted">{t("discharge.empty")}</p> : null}
      {rows.map((row) => (
        <article key={row.id} className="card stack">
          <div className="row">
            <strong>{row.careDate}</strong>
            <StatusPill status={row.recordStatus === "reopened" ? "reopened" : "signed"} messages={messages} />
          </div>
          <p>{row.goalOutcomes}</p>
          <p>{row.recommendations}</p>
          <p>{row.followUp}</p>
          {row.reopenReason ? <p className="muted">{row.reopenReason}</p> : null}
          {canReopen && row.recordStatus !== "reopened" ? (
            <button className="btn btn-secondary btn-sm" type="button" onClick={() => setReopenId(row.id)}>
              {t("discharge.reopen")}
            </button>
          ) : null}
        </article>
      ))}
      <Drawer open={open} title={t("discharge.create")} onClose={() => { setOpen(false); setDirty(false); }} dirty={dirty}>
        <ActionForm action={(form) => createDischargeAction(slug, patientId, form)} submitLabel={t("common.save")} onDirty={() => setDirty(true)} onSuccess={() => { setOpen(false); setDirty(false); }}>
          <Field label={t("discharge.careDate")} name="careDate" type="date" required />
          <div className="field">
            <label htmlFor="status">{t("discharge.status")}</label>
            <select className="select" id="status" name="status" defaultValue="completed">
              <option value="completed">{t("discharge.completed")}</option>
              <option value="partial">{t("discharge.partial")}</option>
              <option value="referred">{t("discharge.referred")}</option>
            </select>
          </div>
          <Area label={t("discharge.goals")} name="goalOutcomes" />
          <Area label={t("discharge.recommendations")} name="recommendations" />
          <Area label={t("discharge.followUp")} name="followUp" />
        </ActionForm>
      </Drawer>
      <Drawer open={Boolean(reopenId)} title={t("discharge.reopen")} onClose={() => setReopenId(null)} dirty={dirty}>
        <ActionForm action={(form) => reopenDischargeAction(slug, patientId, reopenId ?? "", form)} submitLabel={t("common.confirm")} onDirty={() => setDirty(true)} onSuccess={() => { setReopenId(null); setDirty(false); }}>
          <Area label={t("discharge.reopenReason")} name="reason" />
        </ActionForm>
      </Drawer>
    </div>
  );
}
