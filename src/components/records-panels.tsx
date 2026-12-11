"use client";

import Link from "next/link";
import { useState } from "react";
import { Drawer } from "./drawer";
import { ActionForm, Field, Area } from "./action-form";
import { useMessages, useT } from "./messages";
import { StatusPill } from "./ui";
import {
  assignRoleAction,
  attachmentStatusAction,
  createReportAction,
  createRoleAction,
  inviteMemberAction,
  membershipStatusAction,
  resetMemberAuthenticatorAction,
  revokeInvitationAction,
  transferOwnershipAction,
  updateSettingsAction,
  uploadAttachmentAction,
} from "@/app/actions";
import { roleLabel, translate, type Messages } from "@/lib/i18n";

function translatePermission(messages: Messages, grant: string) {
  const label = translate(messages, `permissions.${grant}`);
  return label === `permissions.${grant}` ? grant : label;
}

export function AttachmentsPanel({
  slug,
  patientId,
  rows,
  canUpload,
  canDownload,
}: {
  slug: string;
  patientId: string;
  rows: { id: string; originalName: string; status: string; contentType: string }[];
  canUpload: boolean;
  canDownload: boolean;
}) {
  const t = useT();
  const messages = useMessages();
  const [open, setOpen] = useState(false);
  const [dirty, setDirty] = useState(false);
  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1 className="page-title">{t("attachment.title")}</h1>
          <p className="page-lead">{t("attachment.lead")}</p>
        </div>
        {canUpload ? (
          <button className="btn btn-primary" type="button" onClick={() => setOpen(true)}>
            {t("attachment.upload")}
          </button>
        ) : null}
      </div>
      {rows.length === 0 ? <p className="muted">{t("attachment.empty")}</p> : null}
      {rows.map((row) => (
        <div key={row.id} className="card-sm row">
          <span>{row.originalName}</span>
          <StatusPill status={row.status} messages={messages} />
          {canUpload && row.status === "pending" ? (
            <>
              <button className="btn btn-secondary btn-sm" type="button" onClick={() => attachmentStatusAction(slug, row.id, "cleared")}>
                {t("attachment.clear")}
              </button>
              <button className="btn btn-ghost btn-sm" type="button" onClick={() => attachmentStatusAction(slug, row.id, "rejected")}>
                {t("attachment.reject")}
              </button>
            </>
          ) : null}
          {canDownload && row.status === "cleared" ? (
            <a className="btn btn-secondary btn-sm" href={`/files/${row.id}?practice=${slug}`}>
              {t("common.download")}
            </a>
          ) : null}
        </div>
      ))}
      <Drawer open={open} title={t("attachment.upload")} onClose={() => { setOpen(false); setDirty(false); }} dirty={dirty}>
        <ActionForm action={(form) => uploadAttachmentAction(slug, patientId, form)} submitLabel={t("common.upload")} onDirty={() => setDirty(true)} onSuccess={() => { setOpen(false); setDirty(false); }}>
          <Field label={t("attachment.file")} name="file" type="file" required />
        </ActionForm>
      </Drawer>
    </div>
  );
}

export function ReportsPanel({
  slug,
  patientId,
  rows,
  canGenerate,
}: {
  slug: string;
  patientId: string;
  rows: { id: string; periodStart: string; periodEnd: string; status: string }[];
  canGenerate: boolean;
}) {
  const t = useT();
  const messages = useMessages();
  const [open, setOpen] = useState(false);
  const [dirty, setDirty] = useState(false);
  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1 className="page-title">{t("report.title")}</h1>
          <p className="page-lead">{t("report.lead")}</p>
        </div>
        {canGenerate ? (
          <button className="btn btn-primary" type="button" onClick={() => setOpen(true)}>
            {t("report.create")}
          </button>
        ) : null}
      </div>
      {rows.length === 0 ? <p className="muted">{t("report.empty")}</p> : null}
      {rows.map((row) => (
        <Link key={row.id} href={`/p/${slug}/patients/${patientId}/reports/${row.id}`} className="card-sm card-link row">
          <span>
            {row.periodStart} – {row.periodEnd}
          </span>
          <StatusPill status={row.status} messages={messages} />
        </Link>
      ))}
      <Drawer open={open} title={t("report.create")} onClose={() => { setOpen(false); setDirty(false); }} dirty={dirty}>
        <ActionForm action={(form) => createReportAction(slug, patientId, form)} submitLabel={t("common.save")} onDirty={() => setDirty(true)} onSuccess={() => { setOpen(false); setDirty(false); }}>
          <Field label={t("report.periodStart")} name="periodStart" type="date" required />
          <Field label={t("report.periodEnd")} name="periodEnd" type="date" required />
        </ActionForm>
      </Drawer>
    </div>
  );
}

export function MembersPanel({
  slug,
  members,
  invitations,
  roles,
  canInvite,
  canAssign,
  canSuspend,
  canResetAuthenticator,
  currentUserId,
  isOwner,
}: {
  slug: string;
  members: { id: string; userId: string; name: string; email: string; status: string; roleId: string; roleKey: string; roleName: string; grants?: string[] }[];
  invitations: { id: string; email: string; acceptedAt: string | null; revokedAt: string | null }[];
  roles: { id: string; key: string; name: string }[];
  canInvite: boolean;
  canAssign: boolean;
  canSuspend: boolean;
  canResetAuthenticator: boolean;
  currentUserId: string;
  isOwner: boolean;
}) {
  const t = useT();
  const messages = useMessages();
  const [open, setOpen] = useState(false);
  const [assignId, setAssignId] = useState<string | null>(null);
  const [statusId, setStatusId] = useState<{ id: string; status: "active" | "suspended" } | null>(null);
  const [resetId, setResetId] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const resetMember = members.find((member) => member.id === resetId) ?? null;
  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">{t("members.title")}</h1>
          <p className="page-lead">{t("members.lead")}</p>
        </div>
        {canInvite ? (
          <button className="btn btn-primary" type="button" onClick={() => setOpen(true)}>
            {t("members.invite")}
          </button>
        ) : null}
      </div>
      <div className="table-card">
        <table className="data-table members-table">
          <thead>
            <tr>
              <th>{t("common.name")}</th>
              <th>{t("common.email")}</th>
              <th>{t("members.role")}</th>
              <th>{t("common.status")}</th>
              <th>{t("common.actions")}</th>
            </tr>
          </thead>
          <tbody>
            {members.map((member) => {
              const canResetMember =
                canResetAuthenticator && member.userId !== currentUserId && (isOwner || member.roleKey !== "owner");
              return (
                <tr key={member.id}>
                  <td>{member.name}</td>
                  <td>{member.email}</td>
                  <td>{roleLabel(messages, member.roleKey, member.roleName)}</td>
                  <td>
                    <StatusPill status={member.status} messages={messages} />
                  </td>
                  <td className="member-actions-cell">
                    <div className="member-actions">
                      <details className="permission-details">
                        <summary>{t("members.effective")}</summary>
                        <ul>
                          {(member.grants ?? []).map((grant) => (
                            <li key={grant}>{translatePermission(messages, grant)}</li>
                          ))}
                        </ul>
                      </details>
                      <div className="member-action-buttons">
                        {canAssign ? (
                          <button className="btn btn-ghost btn-sm" type="button" onClick={() => setAssignId(member.id)}>
                            {t("members.assign")}
                          </button>
                        ) : null}
                        {canSuspend && member.status === "active" ? (
                          <button className="btn btn-ghost btn-sm" type="button" onClick={() => setStatusId({ id: member.id, status: "suspended" })}>
                            {t("members.suspend")}
                          </button>
                        ) : null}
                        {canSuspend && member.status === "suspended" ? (
                          <button className="btn btn-ghost btn-sm" type="button" onClick={() => setStatusId({ id: member.id, status: "active" })}>
                            {t("members.restore")}
                          </button>
                        ) : null}
                        {canResetMember ? (
                          <button className="btn btn-ghost btn-sm" type="button" onClick={() => setResetId(member.id)}>
                            {t("members.resetAuthenticator")}
                          </button>
                        ) : canResetAuthenticator ? (
                          <span className="member-action-placeholder" aria-hidden="true" />
                        ) : null}
                      </div>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <section className="stack">
        <h2 className="heading">{t("members.invitations")}</h2>
        {invitations
          .filter((item) => !item.acceptedAt && !item.revokedAt)
          .map((item) => (
            <div key={item.id} className="card-sm row">
              <span>{item.email}</span>
              {canInvite ? (
                <button className="btn btn-ghost btn-sm" type="button" onClick={() => revokeInvitationAction(slug, item.id)}>
                  {t("members.revoke")}
                </button>
              ) : null}
            </div>
          ))}
      </section>
      {isOwner ? (
        <div className="card">
          <ActionForm action={(form) => transferOwnershipAction(slug, form)} submitLabel={t("members.transfer")}>
            <div className="field">
              <label htmlFor="membershipId">{t("members.transferTo")}</label>
              <select className="select" id="membershipId" name="membershipId">
                {members.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.name}
                  </option>
                ))}
              </select>
            </div>
            <Area label={t("members.reason")} name="reason" />
          </ActionForm>
        </div>
      ) : null}
      <Drawer open={open} title={t("members.invite")} onClose={() => { setOpen(false); setDirty(false); }} dirty={dirty}>
        <ActionForm action={(form) => inviteMemberAction(slug, form)} submitLabel={t("members.invite")} onDirty={() => setDirty(true)}>
          <Field label={t("common.email")} name="email" type="email" required />
          <div className="field">
            <label htmlFor="roleId">{t("members.role")}</label>
            <select className="select" id="roleId" name="roleId">
              {roles.map((role) => (
                <option key={role.id} value={role.id}>
                  {roleLabel(messages, role.key, role.name)}
                </option>
              ))}
            </select>
          </div>
        </ActionForm>
      </Drawer>
      <Drawer open={Boolean(assignId)} title={t("members.assign")} onClose={() => setAssignId(null)} dirty={dirty}>
        <ActionForm action={(form) => assignRoleAction(slug, assignId ?? "", form)} submitLabel={t("common.save")} onDirty={() => setDirty(true)} onSuccess={() => { setAssignId(null); setDirty(false); }}>
          <div className="field">
            <label htmlFor="roleId">{t("members.role")}</label>
            <select className="select" id="assign-role" name="roleId">
              {roles.map((role) => (
                <option key={role.id} value={role.id}>
                  {roleLabel(messages, role.key, role.name)}
                </option>
              ))}
            </select>
          </div>
          <Area label={t("members.reason")} name="reason" />
        </ActionForm>
      </Drawer>
      <Drawer open={Boolean(resetId)} title={t("members.resetAuthenticator")} onClose={() => { setResetId(null); setDirty(false); }} dirty={dirty}>
        <ActionForm
          action={(form) => resetMemberAuthenticatorAction(slug, resetId ?? "", form)}
          submitLabel={t("members.resetAuthenticatorConfirm")}
          onDirty={() => setDirty(true)}
          onSuccess={() => { setDirty(false); }}
        >
          <p>{t("members.resetAuthenticatorLead")}</p>
          {resetMember ? <p>{resetMember.name}</p> : null}
          <label className="row">
            <input className="check" type="checkbox" name="confirm" value="yes" required />
            {t("members.resetAuthenticatorConfirm")}
          </label>
        </ActionForm>
      </Drawer>
      <Drawer open={Boolean(statusId)} title={statusId?.status === "suspended" ? t("members.suspend") : t("members.restore")} onClose={() => setStatusId(null)} dirty={dirty}>
        <ActionForm
          action={(form) => membershipStatusAction(slug, statusId?.id ?? "", statusId?.status ?? "suspended", form)}
          submitLabel={t("common.confirm")}
          onDirty={() => setDirty(true)}
          onSuccess={() => { setStatusId(null); setDirty(false); }}
        >
          <Area label={t("members.reason")} name="reason" />
        </ActionForm>
      </Drawer>
    </>
  );
}

export function RolesPanel({
  slug,
  roles,
}: {
  slug: string;
  roles: { id: string; key: string; name: string; protected: boolean }[];
}) {
  const t = useT();
  const messages = useMessages();
  const [open, setOpen] = useState(false);
  const [dirty, setDirty] = useState(false);
  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">{t("roles.title")}</h1>
          <p className="page-lead">{t("roles.lead")}</p>
        </div>
        <button className="btn btn-primary" type="button" onClick={() => setOpen(true)}>
          {t("roles.create")}
        </button>
      </div>
      <div className="stack">
        {roles.map((role) => (
          <Link key={role.id} href={`/p/${slug}/roles/${role.id}`} className="card-sm card-link row">
            <strong>{roleLabel(messages, role.key, role.name)}</strong>
            {role.protected ? <span className="tag tag-violet">{t("roles.protected")}</span> : null}
          </Link>
        ))}
      </div>
      <Drawer open={open} title={t("roles.create")} onClose={() => { setOpen(false); setDirty(false); }} dirty={dirty}>
        <ActionForm action={(form) => createRoleAction(slug, form)} submitLabel={t("common.save")} onDirty={() => setDirty(true)} onSuccess={() => { setOpen(false); setDirty(false); }}>
          <Field label={t("roles.name")} name="name" required />
          <div className="field">
            <label htmlFor="sourceRoleId">{t("roles.copy")}</label>
            <select className="select" id="sourceRoleId" name="sourceRoleId" defaultValue="">
              <option value="">{t("soap.none")}</option>
              {roles.map((role) => (
                <option key={role.id} value={role.id}>
                  {roleLabel(messages, role.key, role.name)}
                </option>
              ))}
            </select>
          </div>
        </ActionForm>
      </Drawer>
    </>
  );
}

export function SettingsForm({
  slug,
  settings,
}: {
  slug: string;
  settings: {
    displayName: string;
    timezone: string;
    currency: string;
    invoicePrefix: string;
    fileSizeLimit: number;
    address: string;
    phone: string;
    email: string;
    invoiceFooter: string;
  };
}) {
  const t = useT();
  return (
    <div className="card">
      <ActionForm action={(form) => updateSettingsAction(slug, form)} submitLabel={t("common.save")}>
        <Field label={t("settings.displayName")} name="displayName" defaultValue={settings.displayName} required />
        <Field label={t("settings.timezone")} name="timezone" defaultValue={settings.timezone} />
        <Field label={t("settings.currency")} name="currency" defaultValue={settings.currency} />
        <Field label={t("settings.invoicePrefix")} name="invoicePrefix" defaultValue={settings.invoicePrefix} />
        <Field label={t("settings.fileLimit")} name="fileSizeLimit" type="number" defaultValue={String(settings.fileSizeLimit)} />
        <Field label={t("settings.address")} name="address" defaultValue={settings.address} />
        <Field label={t("settings.phone")} name="phone" defaultValue={settings.phone} />
        <Field label={t("settings.email")} name="email" defaultValue={settings.email} />
        <Area label={t("settings.invoiceFooter")} name="invoiceFooter" defaultValue={settings.invoiceFooter} />
      </ActionForm>
    </div>
  );
}
