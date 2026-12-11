"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Drawer } from "./drawer";
import { ActionForm, Field } from "./action-form";
import { useT, useMessages } from "./messages";
import { Avatar, StatusPill } from "./ui";
import { registerPatientAction } from "@/app/actions";

type PatientRow = {
  id: string;
  fileId: string;
  firstName: string;
  surname: string;
  phone: string;
  status: string;
  dateOfBirth: string;
};

function patientsHref(slug: string, query: string, status: string, page: number) {
  const params = new URLSearchParams();
  if (query) params.set("q", query);
  if (status && status !== "active") params.set("status", status);
  if (page > 1) params.set("page", String(page));
  const search = params.toString();
  return `/p/${slug}/patients${search ? `?${search}` : ""}`;
}

export function PatientsPanel({
  slug,
  patients,
  canCreate,
  query,
  status,
  page,
  pageCount,
  total,
  pageSize,
}: {
  slug: string;
  patients: PatientRow[];
  canCreate: boolean;
  query: string;
  status: string;
  page: number;
  pageCount: number;
  total: number;
  pageSize: number;
}) {
  const t = useT();
  const messages = useMessages();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [dirty, setDirty] = useState(false);
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = total === 0 ? 0 : from + patients.length - 1;
  const filtered = Boolean(query) || status !== "active";

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">{t("patients.title")}</h1>
          <p className="page-lead">{t("patients.lead")}</p>
        </div>
        {canCreate ? (
          <button type="button" className="btn btn-primary" onClick={() => setOpen(true)}>
            {t("patients.register")}
          </button>
        ) : null}
      </div>
      <form className="table-toolbar" method="get" action={`/p/${slug}/patients`}>
        <div className="search-wrap">
          <input
            className="input-pill"
            name="q"
            defaultValue={query}
            placeholder={t("patients.searchPlaceholder")}
            aria-label={t("nav.search")}
          />
        </div>
        <select className="select" name="status" defaultValue={status} aria-label={t("common.status")} style={{ width: 180 }}>
          <option value="active">{t("status.active")}</option>
          <option value="archived">{t("status.archived")}</option>
          <option value="all">{t("common.all")}</option>
        </select>
        <button className="btn btn-secondary" type="submit">
          {t("common.search")}
        </button>
        {filtered ? (
          <Link className="btn btn-ghost" href={`/p/${slug}/patients`}>
            {t("common.clear")}
          </Link>
        ) : null}
      </form>
      {patients.length === 0 ? (
        <div className="empty-state card">
          <h2 className="heading">{query ? t("patients.empty") : t("patients.emptyList")}</h2>
        </div>
      ) : (
        <div className="table-card">
          <table className="data-table">
            <thead>
              <tr>
                <th>{t("common.patient")}</th>
                <th>{t("common.fileId")}</th>
                <th>{t("patients.dob")}</th>
                <th>{t("common.status")}</th>
              </tr>
            </thead>
            <tbody>
              {patients.map((patient) => (
                <tr key={patient.id}>
                  <td>
                    <Link href={`/p/${slug}/patients/${patient.id}`} className="primary-cell">
                      <Avatar id={patient.id} name={`${patient.firstName} ${patient.surname}`} />
                      <span>
                        <span className="primary-name">
                          {patient.firstName} {patient.surname}
                        </span>
                        <span className="muted" style={{ display: "block" }}>
                          {patient.phone}
                        </span>
                      </span>
                    </Link>
                  </td>
                  <td>{patient.fileId}</td>
                  <td>{patient.dateOfBirth}</td>
                  <td>
                    <StatusPill status={patient.status} messages={messages} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="table-footer">
            <span className="muted">{t("common.pageOf", { from, to, total })}</span>
            <nav className="table-pager" aria-label={t("patients.pagination")}>
              {page > 1 ? (
                <Link className="btn btn-ghost btn-sm" href={patientsHref(slug, query, status, page - 1)}>
                  {t("common.previous")}
                </Link>
              ) : (
                <span className="btn btn-ghost btn-sm" aria-disabled="true">
                  {t("common.previous")}
                </span>
              )}
              <span className="muted">{t("common.pageStatus", { page, pages: pageCount })}</span>
              {page < pageCount ? (
                <Link className="btn btn-ghost btn-sm" href={patientsHref(slug, query, status, page + 1)}>
                  {t("common.next")}
                </Link>
              ) : (
                <span className="btn btn-ghost btn-sm" aria-disabled="true">
                  {t("common.next")}
                </span>
              )}
            </nav>
          </div>
        </div>
      )}
      <Drawer open={open} title={t("patients.register")} onClose={() => { setOpen(false); setDirty(false); }} dirty={dirty}>
        <ActionForm
          action={(form) => registerPatientAction(slug, form)}
          matchBase={`/p/${slug}/patients`}
          submitLabel={t("common.save")}
          onDirty={() => setDirty(true)}
          onSuccess={(result) => {
            setOpen(false);
            setDirty(false);
            if (result.id) router.push(`/p/${slug}/patients/${result.id}`);
          }}
        >
          <Field label={t("patients.firstName")} name="firstName" required />
          <Field label={t("patients.surname")} name="surname" required />
          <Field label={t("patients.saId")} name="saId" />
          <p className="muted">{t("patients.saIdHelp")}</p>
          <Field label={t("patients.dob")} name="dateOfBirth" type="date" required />
          <div className="field">
            <label htmlFor="gender">{t("patients.gender")}</label>
            <select className="select" id="gender" name="gender" defaultValue="unspecified">
              <option value="female">{t("patients.genderFemale")}</option>
              <option value="male">{t("patients.genderMale")}</option>
              <option value="other">{t("patients.genderOther")}</option>
              <option value="unspecified">{t("patients.genderUnspecified")}</option>
            </select>
          </div>
          <Field label={t("patients.contact")} name="phone" />
          <Field label={t("patients.email")} name="email" type="email" />
          <Field label={t("patients.address")} name="address" />
          <Field label={t("patients.medicalAid")} name="medicalAidName" />
          <Field label={t("patients.membershipNumber")} name="medicalAidNumber" />
          <Field label={t("patients.condition")} name="primaryCondition" />
          <Field label={t("patients.source")} name="referringSource" />
          <Field label={t("patients.registrationDate")} name="registrationDate" type="date" required />
        </ActionForm>
      </Drawer>
    </>
  );
}
