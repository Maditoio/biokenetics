"use client";

import { useState } from "react";
import { Drawer } from "./drawer";
import { ActionForm, Field, Area } from "./action-form";
import { useT } from "./messages";
import {
  archivePatientAction,
  revealSaIdAction,
  updatePatientAction,
} from "@/app/actions";

export function PatientHeaderActions({
  slug,
  patient,
  canEdit,
  canArchive,
  canRestore,
}: {
  slug: string;
  patient: {
    id: string;
    firstName: string;
    surname: string;
    dateOfBirth: string;
    gender: string;
    phone: string;
    email: string;
    address: string;
    medicalAidName: string;
    medicalAidNumber: string;
    primaryCondition: string;
    referringSource: string;
    registrationDate: string;
    status: string;
    version: number;
    saIdLast4: string | null;
  };
  canEdit: boolean;
  canArchive: boolean;
  canRestore: boolean;
}) {
  const t = useT();
  const [mode, setMode] = useState<"edit" | "archive" | "restore" | null>(null);
  const [dirty, setDirty] = useState(false);
  const [revealed, setRevealed] = useState<string | null>(null);

  return (
    <div className="row">
      {patient.saIdLast4 ? <span className="muted">{t("patients.maskedId", { last4: patient.saIdLast4 })}</span> : <span className="muted">{t("patients.noId")}</span>}
      {canEdit && patient.saIdLast4 ? (
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={async () => {
            const result = await revealSaIdAction(slug, patient.id);
            if (result.ok) setRevealed(result.extra ?? null);
          }}
        >
          {t("patients.revealId")}
        </button>
      ) : null}
      {revealed ? <span>{revealed}</span> : null}
      {canEdit ? (
        <button type="button" className="btn btn-secondary" onClick={() => setMode("edit")}>
          {t("patients.edit")}
        </button>
      ) : null}
      {canArchive && patient.status === "active" ? (
        <button type="button" className="btn btn-secondary" onClick={() => setMode("archive")}>
          {t("patients.archive")}
        </button>
      ) : null}
      {canRestore && patient.status === "archived" ? (
        <button type="button" className="btn btn-secondary" onClick={() => setMode("restore")}>
          {t("patients.restore")}
        </button>
      ) : null}
      <Drawer open={mode === "edit"} title={t("patients.edit")} onClose={() => { setMode(null); setDirty(false); }} dirty={dirty}>
        <ActionForm action={(form) => updatePatientAction(slug, patient.id, form)} submitLabel={t("common.save")} onDirty={() => setDirty(true)} onSuccess={() => { setMode(null); setDirty(false); }}>
          <input type="hidden" name="version" value={patient.version} />
          <Field label={t("patients.firstName")} name="firstName" defaultValue={patient.firstName} required />
          <Field label={t("patients.surname")} name="surname" defaultValue={patient.surname} required />
          <Field label={t("patients.saId")} name="saId" />
          <Field label={t("patients.dob")} name="dateOfBirth" type="date" defaultValue={patient.dateOfBirth} required />
          <div className="field">
            <label htmlFor="gender">{t("patients.gender")}</label>
            <select className="select" id="gender" name="gender" defaultValue={patient.gender || "unspecified"}>
              <option value="female">{t("patients.genderFemale")}</option>
              <option value="male">{t("patients.genderMale")}</option>
              <option value="other">{t("patients.genderOther")}</option>
              <option value="unspecified">{t("patients.genderUnspecified")}</option>
            </select>
          </div>
          <Field label={t("patients.contact")} name="phone" defaultValue={patient.phone} />
          <Field label={t("patients.email")} name="email" defaultValue={patient.email} />
          <Field label={t("patients.address")} name="address" defaultValue={patient.address} />
          <Field label={t("patients.medicalAid")} name="medicalAidName" defaultValue={patient.medicalAidName} />
          <Field label={t("patients.membershipNumber")} name="medicalAidNumber" defaultValue={patient.medicalAidNumber} />
          <Field label={t("patients.condition")} name="primaryCondition" defaultValue={patient.primaryCondition} />
          <Field label={t("patients.source")} name="referringSource" defaultValue={patient.referringSource} />
          <Field label={t("patients.registrationDate")} name="registrationDate" type="date" defaultValue={patient.registrationDate} />
        </ActionForm>
      </Drawer>
      <Drawer open={mode === "archive" || mode === "restore"} title={mode === "restore" ? t("patients.restore") : t("patients.archive")} onClose={() => setMode(null)} dirty={dirty}>
        <ActionForm
          action={(form) => archivePatientAction(slug, patient.id, mode === "archive", form)}
          submitLabel={t("common.confirm")}
          onDirty={() => setDirty(true)}
          onSuccess={() => { setMode(null); setDirty(false); }}
        >
          <Area label={mode === "restore" ? t("patients.restoreReason") : t("patients.archiveReason")} name="reason" />
        </ActionForm>
      </Drawer>
    </div>
  );
}
