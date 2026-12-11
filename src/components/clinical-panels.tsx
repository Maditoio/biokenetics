"use client";

import { useState } from "react";
import { Drawer } from "./drawer";
import { ActionForm, Field, Area } from "./action-form";
import { useMessages, useT } from "./messages";
import { StatusPill } from "./ui";
import {
  amendAssessmentAction,
  amendSoapAction,
  createAssessmentAction,
  createSoapAction,
  deleteAssessmentAction,
  deleteSoapAction,
  saveHistoryAction,
  signAssessmentAction,
  signSoapAction,
  updateAssessmentAction,
  updateSoapAction,
} from "@/app/actions";

export function HistoryPanel({
  slug,
  patientId,
  canCreate,
  versions,
}: {
  slug: string;
  patientId: string;
  canCreate: boolean;
  versions: { id: string; versionNumber: number; payload: Record<string, string>; createdAt: string }[];
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [dirty, setDirty] = useState(false);
  const fields = [
    ["presenting", "history.presenting"],
    ["injuries", "history.injuries"],
    ["surgeries", "history.surgeries"],
    ["diagnoses", "history.diagnoses"],
    ["medications", "history.medications"],
    ["rehab", "history.rehab"],
    ["allergies", "history.allergies"],
    ["family", "history.family"],
    ["occupation", "history.occupation"],
    ["lifestyle", "history.lifestyle"],
    ["investigations", "history.investigations"],
  ] as const;
  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1 className="page-title">{t("history.title")}</h1>
          <p className="page-lead">{t("history.lead")}</p>
        </div>
        {canCreate ? (
          <button className="btn btn-primary" type="button" onClick={() => setOpen(true)}>
            {t("history.newVersion")}
          </button>
        ) : null}
      </div>
      {versions.length === 0 ? <p className="muted">{t("history.empty")}</p> : null}
      {versions.map((version) => (
        <article key={version.id} className="card stack">
          <h2 className="subheading">{t("history.versionLabel", { version: version.versionNumber })}</h2>
          {fields.map(([key, label]) =>
            version.payload[key] ? (
              <p key={key}>
                <strong>{t(label)}: </strong>
                {version.payload[key]}
              </p>
            ) : null,
          )}
        </article>
      ))}
      <Drawer open={open} title={t("history.newVersion")} onClose={() => { setOpen(false); setDirty(false); }} dirty={dirty} wide>
        <ActionForm action={(form) => saveHistoryAction(slug, patientId, form)} submitLabel={t("common.save")} onDirty={() => setDirty(true)} onSuccess={() => { setOpen(false); setDirty(false); }}>
          {fields.map(([key, label]) => (
            <Area key={key} label={t(label)} name={key} />
          ))}
        </ActionForm>
      </Drawer>
    </div>
  );
}

const assessmentFields = [
  ["subjective", "assessment.subjective"],
  ["pain", "assessment.pain"],
  ["posture", "assessment.posture"],
  ["rom", "assessment.rom"],
  ["strength", "assessment.strength"],
  ["flexibility", "assessment.flexibility"],
  ["coordination", "assessment.coordination"],
  ["balance", "assessment.balance"],
  ["functional", "assessment.functional"],
  ["cardio", "assessment.cardio"],
  ["anthropometrics", "assessment.anthropometrics"],
  ["outcomes", "assessment.outcomes"],
  ["interpretation", "assessment.interpretation"],
  ["impairments", "assessment.impairments"],
  ["limitations", "assessment.limitations"],
  ["goals", "assessment.goals"],
  ["proposed", "assessment.proposed"],
] as const;

export function AssessmentPanel({
  slug,
  patientId,
  rows,
  canCreate,
  canEdit,
  canSign,
  canAmend,
  canDelete,
}: {
  slug: string;
  patientId: string;
  rows: { id: string; careDate: string; status: string; version: number; payload: Record<string, string> }[];
  canCreate: boolean;
  canEdit: boolean;
  canSign: boolean;
  canAmend: boolean;
  canDelete: boolean;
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
          <h1 className="page-title">{t("assessment.title")}</h1>
          <p className="page-lead">{t("assessment.lead")}</p>
        </div>
        {canCreate ? (
          <button className="btn btn-primary" type="button" onClick={() => { setEditing(null); setOpen(true); }}>
            {t("assessment.create")}
          </button>
        ) : null}
      </div>
      {rows.length === 0 ? <p className="muted">{t("assessment.empty")}</p> : null}
      {rows.map((row) => (
        <article key={row.id} className="card stack">
          <div className="row">
            <strong>{row.careDate}</strong>
            <StatusPill status={row.status} messages={messages} />
          </div>
          {assessmentFields.map(([key, label]) =>
            row.payload?.[key] ? (
              <p key={key}>
                <strong>{t(label)}: </strong>
                {String(row.payload[key])}
              </p>
            ) : null,
          )}
          <div className="row">
            {canEdit && row.status === "draft" ? (
              <button className="btn btn-secondary btn-sm" type="button" onClick={() => { setEditing(row); setOpen(true); }}>
                {t("common.edit")}
              </button>
            ) : null}
            {canSign && row.status === "draft" ? (
              <button className="btn btn-primary btn-sm" type="button" onClick={() => signAssessmentAction(slug, patientId, row.id)}>
                {t("common.sign")}
              </button>
            ) : null}
            {canAmend && row.status === "signed" ? (
              <button className="btn btn-secondary btn-sm" type="button" onClick={() => { setEditing(row); setOpen(true); }}>
                {t("common.amend")}
              </button>
            ) : null}
            {canDelete && row.status === "draft" ? (
              <button className="btn btn-ghost btn-sm" type="button" onClick={() => deleteAssessmentAction(slug, patientId, row.id)}>
                {t("assessment.deleteDraft")}
              </button>
            ) : null}
          </div>
        </article>
      ))}
      <Drawer open={open} title={editing ? t("common.edit") : t("assessment.create")} onClose={() => { setOpen(false); setDirty(false); }} dirty={dirty} wide>
        <ActionForm
          action={(form) => {
            if (!editing) return createAssessmentAction(slug, patientId, form);
            if (editing.status === "signed") return amendAssessmentAction(slug, patientId, editing.id, form);
            return updateAssessmentAction(slug, patientId, editing.id, form);
          }}
          submitLabel={t("common.save")}
          onDirty={() => setDirty(true)}
          onSuccess={() => { setOpen(false); setEditing(null); setDirty(false); }}
        >
          <Field label={t("assessment.careDate")} name="careDate" type="date" defaultValue={editing?.careDate} required />
          {editing ? <input type="hidden" name="version" value={editing.version} /> : null}
          {editing?.status === "signed" ? <Area label={t("common.amendReason")} name="reason" /> : null}
          {assessmentFields.map(([key, label]) => (
            <Area key={key} label={t(label)} name={key} defaultValue={editing?.payload?.[key] ? String(editing.payload[key]) : ""} />
          ))}
        </ActionForm>
      </Drawer>
    </div>
  );
}

export function SoapPanel({
  slug,
  patientId,
  rows,
  assessments,
  sessions,
  reassessments,
  canCreate,
  canEdit,
  canSign,
  canAmend,
  canDelete,
}: {
  slug: string;
  patientId: string;
  rows: { id: string; careDate: string; status: string; version: number; subjective: string; objective: string; assessment: string; plan: string }[];
  assessments: { id: string; careDate: string }[];
  sessions: { id: string; careDate: string }[];
  reassessments: { id: string; careDate: string }[];
  canCreate: boolean;
  canEdit: boolean;
  canSign: boolean;
  canAmend: boolean;
  canDelete: boolean;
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
          <h1 className="page-title">{t("soap.title")}</h1>
          <p className="page-lead">{t("soap.lead")}</p>
        </div>
        {canCreate ? (
          <button className="btn btn-primary" type="button" onClick={() => { setEditing(null); setOpen(true); }}>
            {t("soap.create")}
          </button>
        ) : null}
      </div>
      {rows.length === 0 ? <p className="muted">{t("soap.empty")}</p> : null}
      {rows.map((row) => (
        <article key={row.id} className="card stack">
          <div className="row">
            <strong>{row.careDate}</strong>
            <StatusPill status={row.status} messages={messages} />
          </div>
          <p><strong>{t("soap.subjective")}: </strong>{row.subjective}</p>
          <p><strong>{t("soap.objective")}: </strong>{row.objective}</p>
          <p><strong>{t("soap.assessment")}: </strong>{row.assessment}</p>
          <p><strong>{t("soap.plan")}: </strong>{row.plan}</p>
          <div className="row">
            {canEdit && row.status === "draft" ? <button className="btn btn-secondary btn-sm" type="button" onClick={() => { setEditing(row); setOpen(true); }}>{t("common.edit")}</button> : null}
            {canSign && row.status === "draft" ? <button className="btn btn-primary btn-sm" type="button" onClick={() => signSoapAction(slug, patientId, row.id)}>{t("common.sign")}</button> : null}
            {canAmend && row.status === "signed" ? <button className="btn btn-secondary btn-sm" type="button" onClick={() => { setEditing(row); setOpen(true); }}>{t("common.amend")}</button> : null}
            {canDelete && row.status === "draft" ? <button className="btn btn-ghost btn-sm" type="button" onClick={() => deleteSoapAction(slug, patientId, row.id)}>{t("common.delete")}</button> : null}
          </div>
        </article>
      ))}
      <Drawer open={open} title={t("soap.create")} onClose={() => { setOpen(false); setDirty(false); }} dirty={dirty} wide>
        <ActionForm
          action={(form) => {
            if (!editing) return createSoapAction(slug, patientId, form);
            if (editing.status === "signed") return amendSoapAction(slug, patientId, editing.id, form);
            return updateSoapAction(slug, patientId, editing.id, form);
          }}
          submitLabel={t("common.save")}
          onDirty={() => setDirty(true)}
          onSuccess={() => { setOpen(false); setEditing(null); setDirty(false); }}
        >
          <Field label={t("assessment.careDate")} name="careDate" type="date" defaultValue={editing?.careDate} required />
          {editing ? <input type="hidden" name="version" value={editing.version} /> : null}
          {editing?.status === "signed" ? <Area label={t("common.amendReason")} name="reason" /> : null}
          <Area label={t("soap.subjective")} name="subjective" defaultValue={editing?.subjective} />
          <Area label={t("soap.objective")} name="objective" defaultValue={editing?.objective} />
          <Area label={t("soap.assessment")} name="assessment" defaultValue={editing?.assessment} />
          <Area label={t("soap.plan")} name="plan" defaultValue={editing?.plan} />
          {!editing ? (
            <>
              <div className="field">
                <label htmlFor="assessmentId">{t("soap.linkAssessment")}</label>
                <select className="select" id="assessmentId" name="assessmentId" defaultValue="">
                  <option value="">{t("soap.none")}</option>
                  {assessments.map((item) => <option key={item.id} value={item.id}>{item.careDate}</option>)}
                </select>
              </div>
              <div className="field">
                <label htmlFor="sessionId">{t("soap.linkSession")}</label>
                <select className="select" id="sessionId" name="sessionId" defaultValue="">
                  <option value="">{t("soap.none")}</option>
                  {sessions.map((item) => <option key={item.id} value={item.id}>{item.careDate}</option>)}
                </select>
              </div>
              <div className="field">
                <label htmlFor="reassessmentId">{t("soap.linkReassessment")}</label>
                <select className="select" id="reassessmentId" name="reassessmentId" defaultValue="">
                  <option value="">{t("soap.none")}</option>
                  {reassessments.map((item) => <option key={item.id} value={item.id}>{item.careDate}</option>)}
                </select>
              </div>
            </>
          ) : null}
        </ActionForm>
      </Drawer>
    </div>
  );
}
