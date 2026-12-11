"use client";

import Link from "next/link";
import { useState } from "react";
import { Drawer } from "./drawer";
import { ActionForm, Field, Area } from "./action-form";
import { ActionNotice, useActionNotice } from "./action-notice";
import { useMessages, useT } from "./messages";
import { StatusPill } from "./ui";
import { PatientPicker } from "./patient-picker";
import { InvoiceLines } from "./invoice-lines";
import {
  createClaimAction,
  createInvoiceAction,
  deleteInvoiceAction,
  exportFinanceAction,
  issueInvoiceAction,
  recordPaymentAction,
  reversePaymentAction,
  updateClaimAction,
  updateInvoiceAction,
  voidInvoiceAction,
} from "@/app/actions";

export function InvoiceList({
  slug,
  rows,
  canCreate,
  canExport,
  canSelectPatient,
  unpaid,
  query,
  from,
  to,
}: {
  slug: string;
  rows: { id: string; number: string; invoiceDate: string; status: string; fileId: string; firstName: string; surname: string; totalLabel: string; balanceLabel: string }[];
  canCreate: boolean;
  canExport: boolean;
  canSelectPatient: boolean;
  unpaid: boolean;
  query: string;
  from: string;
  to: string;
}) {
  const t = useT();
  const messages = useMessages();
  const [open, setOpen] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [patientId, setPatientId] = useState("");
  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">{t("invoice.title")}</h1>
          <p className="page-lead">{t("invoice.lead")}</p>
        </div>
        <div className="row">
          {canExport ? (
            <button
              className="btn btn-secondary"
              type="button"
              onClick={async () => {
                const result = await exportFinanceAction(slug);
                if (result.ok && result.csv) {
                  const blob = new Blob([result.csv], { type: "text/csv" });
                  const url = URL.createObjectURL(blob);
                  const link = document.createElement("a");
                  link.href = url;
                  link.download = "invoices.csv";
                  link.click();
                  URL.revokeObjectURL(url);
                }
              }}
            >
              {t("invoice.financialExport")}
            </button>
          ) : null}
          {canCreate ? (
            <button className="btn btn-primary" type="button" onClick={() => setOpen(true)}>
              {t("invoice.create")}
            </button>
          ) : null}
        </div>
      </div>
      <form className="table-toolbar" method="get">
        <input className="input" name="q" defaultValue={query} placeholder={t("invoice.search")} aria-label={t("invoice.search")} />
        <input className="input" type="date" name="from" defaultValue={from} aria-label={t("schedule.from")} />
        <input className="input" type="date" name="to" defaultValue={to} aria-label={t("schedule.to")} />
        <label className="row">
          <input className="check" type="checkbox" name="unpaid" value="1" defaultChecked={unpaid} />
          {t("invoice.unpaid")}
        </label>
        <button className="btn btn-secondary" type="submit">
          {t("common.filter")}
        </button>
      </form>
      {rows.length === 0 ? (
        <div className="empty-state card">
          <h2 className="heading">{t("invoice.empty")}</h2>
        </div>
      ) : (
        <div className="table-card">
          <table className="data-table">
            <thead>
              <tr>
                <th>{t("invoice.number")}</th>
                <th>{t("common.fileId")}</th>
                <th>{t("common.patient")}</th>
                <th>{t("invoice.invoiceDate")}</th>
                <th>{t("invoice.balance")}</th>
                <th>{t("common.status")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td>
                    <Link href={`/p/${slug}/invoices/${row.id}`}>{row.number}</Link>
                  </td>
                  <td>{row.fileId}</td>
                  <td>
                    {row.firstName} {row.surname}
                  </td>
                  <td>{row.invoiceDate}</td>
                  <td>{row.balanceLabel}</td>
                  <td>
                    <StatusPill status={row.status} messages={messages} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Drawer open={open} title={t("invoice.create")} onClose={() => { setOpen(false); setDirty(false); }} dirty={dirty} wide>
        <ActionForm action={(form) => createInvoiceAction(slug, form)} submitLabel={t("common.save")} onDirty={() => setDirty(true)} onSuccess={() => { setOpen(false); setDirty(false); }}>
          {canSelectPatient ? (
            <PatientPicker key={open ? "open" : "closed"} slug={slug} onSelect={(patient) => setPatientId(patient?.id ?? "")} />
          ) : null}
          <Field label={t("invoice.invoiceDate")} name="invoiceDate" type="date" required />
          <InvoiceLines slug={slug} patientId={patientId} />
        </ActionForm>
      </Drawer>
    </>
  );
}

export function InvoiceDetail({
  slug,
  invoice,
  lines,
  payments,
  claims,
  totals,
  canIssue,
  canVoid,
  canDelete,
  canPay,
  canReverse,
  canClaim,
  canEdit,
}: {
  slug: string;
  invoice: { id: string; number: string; status: string; invoiceDate: string; version: number; patientId: string };
  lines: { id: string; description: string; serviceDate: string; amountLabel: string; amount: string; sessionId: string }[];
  payments: { id: string; amountLabel: string; payerType: string; method: string; paidOn: string; reference: string; reversed: boolean }[];
  claims: { id: string; reference: string; status: string; history: { id: string; toStatus: string; note: string; createdAt: string }[] }[];
  totals: { total: string; paid: string; balance: string };
  canIssue: boolean;
  canVoid: boolean;
  canDelete: boolean;
  canPay: boolean;
  canReverse: boolean;
  canClaim: boolean;
  canEdit: boolean;
}) {
  const t = useT();
  const messages = useMessages();
  const [mode, setMode] = useState<"pay" | "void" | "claim" | "reverse" | "claimUpdate" | "edit" | null>(null);
  const [target, setTarget] = useState<string>("");
  const [dirty, setDirty] = useState(false);
  const { notice, busy, run } = useActionNotice();
  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1 className="page-title">{invoice.number}</h1>
          <p className="page-lead">{invoice.invoiceDate}</p>
        </div>
        <StatusPill status={invoice.status} messages={messages} />
      </div>
      <div className="grid-cards">
        <div className="card-sm"><div className="stat-label">{t("invoice.total")}</div><div className="stat-value">{totals.total}</div></div>
        <div className="card-sm"><div className="stat-label">{t("invoice.paid")}</div><div className="stat-value">{totals.paid}</div></div>
        <div className="card-sm"><div className="stat-label">{t("invoice.balance")}</div><div className="stat-value">{totals.balance}</div></div>
      </div>
      <ActionNotice notice={notice} />
      <div className="row">
        {canEdit && invoice.status === "draft" ? <button className="btn btn-secondary" type="button" onClick={() => setMode("edit")}>{t("common.edit")}</button> : null}
        {canIssue && invoice.status === "draft" ? <button className="btn btn-primary" type="button" disabled={busy} onClick={() => run(() => issueInvoiceAction(slug, invoice.id))}>{t("invoice.issue")}</button> : null}
        {canVoid && invoice.status === "issued" ? <button className="btn btn-secondary" type="button" onClick={() => setMode("void")}>{t("invoice.void")}</button> : null}
        {canDelete && invoice.status === "draft" ? <button className="btn btn-ghost" type="button" disabled={busy} onClick={() => run(() => deleteInvoiceAction(slug, invoice.id))}>{t("invoice.deleteDraft")}</button> : null}
        {canPay && invoice.status === "issued" ? <button className="btn btn-primary" type="button" onClick={() => setMode("pay")}>{t("invoice.recordPayment")}</button> : null}
        {canClaim ? <button className="btn btn-secondary" type="button" onClick={() => setMode("claim")}>{t("invoice.addClaim")}</button> : null}
      </div>
      <section className="stack">
        <h2 className="heading">{t("invoice.lines")}</h2>
        {lines.map((line) => (
          <div key={line.id} className="card-sm row">
            <span>{line.serviceDate}</span>
            <span>{line.description}</span>
            <strong>{line.amountLabel}</strong>
          </div>
        ))}
      </section>
      <section className="stack">
        <h2 className="heading">{t("invoice.payments")}</h2>
        {payments.map((payment) => (
          <div key={payment.id} className="card-sm row">
            <span>{payment.paidOn}</span>
            <span>{payment.amountLabel}</span>
            <span>{payment.reference}</span>
            {payment.reversed ? <span className="muted">{t("invoice.reversed")}</span> : null}
            {canReverse && !payment.reversed ? (
              <button className="btn btn-ghost btn-sm" type="button" onClick={() => { setTarget(payment.id); setMode("reverse"); }}>
                {t("invoice.reverse")}
              </button>
            ) : null}
          </div>
        ))}
      </section>
      <section className="stack">
        <h2 className="heading">{t("invoice.claims")}</h2>
        {claims.map((claim) => (
          <div key={claim.id} className="card stack">
            <div className="row">
              <strong>{claim.reference}</strong>
              <StatusPill status={claim.status} messages={messages} />
              {canClaim ? (
                <button className="btn btn-secondary btn-sm" type="button" onClick={() => { setTarget(claim.id); setMode("claimUpdate"); }}>
                  {t("claim.update")}
                </button>
              ) : null}
            </div>
            {claim.history.map((item) => (
              <p key={item.id} className="muted">
                {messages.status && item.toStatus in messages.status ? messages.status[item.toStatus as keyof typeof messages.status] : item.toStatus} {item.note}
              </p>
            ))}
          </div>
        ))}
      </section>
      <Drawer open={mode === "edit"} title={t("common.edit")} onClose={() => setMode(null)} dirty={dirty} wide>
        <ActionForm action={(form) => updateInvoiceAction(slug, invoice.id, form)} submitLabel={t("common.save")} onDirty={() => setDirty(true)} onSuccess={() => { setMode(null); setDirty(false); }}>
          <input type="hidden" name="version" value={invoice.version} />
          <Field label={t("invoice.invoiceDate")} name="invoiceDate" type="date" defaultValue={invoice.invoiceDate} required />
          <InvoiceLines
            slug={slug}
            patientId={invoice.patientId}
            initial={lines.map((line) => ({ description: line.description, serviceDate: line.serviceDate, amount: line.amount, sessionId: line.sessionId }))}
          />
        </ActionForm>
      </Drawer>
      <Drawer open={mode === "pay"} title={t("invoice.recordPayment")} onClose={() => setMode(null)} dirty={dirty}>
        <ActionForm action={(form) => recordPaymentAction(slug, invoice.id, form)} submitLabel={t("common.save")} onDirty={() => setDirty(true)} onSuccess={() => { setMode(null); setDirty(false); }}>
          <Field label={t("invoice.amount")} name="amount" required />
          <div className="field">
            <label htmlFor="payerType">{t("invoice.payer")}</label>
            <select className="select" id="payerType" name="payerType" defaultValue="patient">
              <option value="patient">{t("invoice.payerPatient")}</option>
              <option value="medical_aid">{t("invoice.payerAid")}</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="method">{t("invoice.method")}</label>
            <select className="select" id="method" name="method" defaultValue="eft">
              <option value="cash">{t("invoice.methodCash")}</option>
              <option value="card">{t("invoice.methodCard")}</option>
              <option value="eft">{t("invoice.methodEft")}</option>
              <option value="other">{t("invoice.methodOther")}</option>
            </select>
          </div>
          <Field label={t("invoice.paidOn")} name="paidOn" type="date" required />
          <Field label={t("invoice.reference")} name="reference" />
          <input type="hidden" name="idempotencyKey" value={`${invoice.id}-${invoice.number}-${invoice.status}`} />
        </ActionForm>
      </Drawer>
      <Drawer open={mode === "void"} title={t("invoice.void")} onClose={() => setMode(null)} dirty={dirty}>
        <ActionForm action={(form) => voidInvoiceAction(slug, invoice.id, form)} submitLabel={t("common.confirm")} onDirty={() => setDirty(true)} onSuccess={() => { setMode(null); setDirty(false); }}>
          <Area label={t("invoice.voidReason")} name="reason" />
        </ActionForm>
      </Drawer>
      <Drawer open={mode === "reverse"} title={t("invoice.reverse")} onClose={() => setMode(null)} dirty={dirty}>
        <ActionForm action={(form) => reversePaymentAction(slug, target, form)} submitLabel={t("common.confirm")} onDirty={() => setDirty(true)} onSuccess={() => { setMode(null); setDirty(false); }}>
          <Area label={t("invoice.reverseReason")} name="reason" />
        </ActionForm>
      </Drawer>
      <Drawer open={mode === "claim"} title={t("invoice.addClaim")} onClose={() => setMode(null)} dirty={dirty}>
        <ActionForm action={(form) => createClaimAction(slug, invoice.id, form)} submitLabel={t("common.save")} onDirty={() => setDirty(true)} onSuccess={() => { setMode(null); setDirty(false); }}>
          <Field label={t("claim.reference")} name="reference" required />
          <Area label={t("common.notes")} name="notes" />
          {lines.map((line) => (
            <label key={line.id} className="row">
              <input className="check" type="checkbox" name="lineId" value={line.id} defaultChecked />
              {line.description}
            </label>
          ))}
        </ActionForm>
      </Drawer>
      <Drawer open={mode === "claimUpdate"} title={t("claim.update")} onClose={() => setMode(null)} dirty={dirty}>
        <ActionForm action={(form) => updateClaimAction(slug, target, form)} submitLabel={t("common.save")} onDirty={() => setDirty(true)} onSuccess={() => { setMode(null); setDirty(false); }}>
          <div className="field">
            <label htmlFor="status">{t("claim.status")}</label>
            <select className="select" id="status" name="status" defaultValue="submitted">
              <option value="not_submitted">{t("status.not_submitted")}</option>
              <option value="submitted">{t("status.submitted")}</option>
              <option value="pending">{t("status.pending")}</option>
              <option value="paid">{t("status.paid")}</option>
              <option value="rejected">{t("status.rejected")}</option>
              <option value="partially_paid">{t("status.partially_paid")}</option>
            </select>
          </div>
          <Area label={t("claim.note")} name="note" />
        </ActionForm>
      </Drawer>
    </div>
  );
}

export function ClaimsList({
  slug,
  rows,
}: {
  slug: string;
  rows: { id: string; reference: string; status: string; number: string; invoiceId: string; fileId: string; firstName: string; surname: string }[];
}) {
  const t = useT();
  const messages = useMessages();
  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">{t("claim.title")}</h1>
          <p className="page-lead">{t("claim.lead")}</p>
        </div>
      </div>
      {rows.length === 0 ? (
        <div className="empty-state card"><h2 className="heading">{t("claim.empty")}</h2></div>
      ) : (
        <div className="table-card">
          <table className="data-table">
            <thead>
              <tr>
                <th>{t("claim.reference")}</th>
                <th>{t("claim.invoice")}</th>
                <th>{t("common.fileId")}</th>
                <th>{t("common.patient")}</th>
                <th>{t("common.status")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <td>{row.reference}</td>
                  <td><Link href={`/p/${slug}/invoices/${row.invoiceId}`}>{row.number}</Link></td>
                  <td>{row.fileId}</td>
                  <td>{row.firstName} {row.surname}</td>
                  <td><StatusPill status={row.status} messages={messages} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
