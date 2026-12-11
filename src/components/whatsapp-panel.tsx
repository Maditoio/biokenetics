"use client";

import { ActionForm, Field } from "./action-form";
import { ActionNotice, useActionNotice } from "./action-notice";
import { useT } from "./messages";
import { saveWhatsAppSettingsAction, sendDueRemindersAction, simulateWhatsAppAction } from "@/app/actions";

function statusLabel(t: (key: string) => string, status: string) {
  const key = `whatsapp.status.${status}`;
  const label = t(key);
  return label === key ? status : label;
}

export function WhatsAppPanel({
  slug,
  canConfigure,
  canSimulate,
  canSendDue,
  webhookUrl,
  settings,
  messages,
  reminders,
}: {
  slug: string;
  canConfigure: boolean;
  canSimulate: boolean;
  canSendDue: boolean;
  webhookUrl: string;
  settings: {
    enabled: boolean;
    phoneNumberId: string;
    displayNumber: string;
    hasAccessToken: boolean;
    hasVerifyToken: boolean;
    hasAppSecret: boolean;
    remindersEnabled: boolean;
    reminderHours: number;
    bookingOpen: string;
    bookingClose: string;
    bookingSlotMinutes: number;
    bookingDays: string;
    deliveryReady: boolean;
  };
  messages: { id: string; direction: string; phone: string; body: string; status: string; createdAt: string; patientLabel: string }[];
  reminders: { id: string; status: string; createdAt: string; patientLabel: string }[];
}) {
  const t = useT();
  const days = settings.bookingDays.split(",");
  const { notice, busy, run } = useActionNotice();
  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1 className="page-title">{t("whatsapp.title")}</h1>
          <p className="page-lead">{t("whatsapp.lead")}</p>
        </div>
        {canSendDue ? (
          <button className="btn btn-secondary" type="button" disabled={busy} onClick={() => run(() => sendDueRemindersAction(slug))}>
            {t("whatsapp.sendDue")}
          </button>
        ) : null}
      </div>
      <ActionNotice notice={notice} />
      <div className="grid-cards">
        <div className="card-sm">
          <div className="stat-label">{t("whatsapp.delivery")}</div>
          <p>{settings.deliveryReady ? t("whatsapp.ready") : t("whatsapp.notReady")}</p>
        </div>
        <div className="card-sm">
          <div className="stat-label">{t("whatsapp.displayNumber")}</div>
          <p>{settings.displayNumber || t("whatsapp.notSet")}</p>
        </div>
        <div className="card-sm">
          <div className="stat-label">{t("whatsapp.bookingWindow")}</div>
          <p>
            {settings.bookingOpen} – {settings.bookingClose}
          </p>
          <p className="muted">
            {settings.bookingSlotMinutes} {t("whatsapp.minutes")}
          </p>
        </div>
      </div>
      {canConfigure ? (
        <div className="card">
          <h2 className="heading">{t("whatsapp.settings")}</h2>
          <ActionForm action={(form) => saveWhatsAppSettingsAction(slug, form)} submitLabel={t("common.save")}>
            <label className="row">
              <input className="check" type="checkbox" name="enabled" defaultChecked={settings.enabled} />
              {t("whatsapp.enabled")}
            </label>
            <div className="settings-grid">
              <Field label={t("whatsapp.phoneNumberId")} name="phoneNumberId" defaultValue={settings.phoneNumberId} />
              <Field label={t("whatsapp.displayNumber")} name="displayNumber" defaultValue={settings.displayNumber} />
              <Field label={settings.hasAccessToken ? t("whatsapp.accessTokenSaved") : t("whatsapp.accessToken")} name="accessToken" type="password" />
              <Field label={settings.hasVerifyToken ? t("whatsapp.verifyTokenSaved") : t("whatsapp.verifyToken")} name="verifyToken" type="password" />
              <Field label={settings.hasAppSecret ? t("whatsapp.appSecretSaved") : t("whatsapp.appSecret")} name="appSecret" type="password" />
              <Field label={t("whatsapp.reminderHours")} name="reminderHours" type="number" defaultValue={String(settings.reminderHours)} />
              <Field label={t("whatsapp.bookingOpen")} name="bookingOpen" type="time" defaultValue={settings.bookingOpen} />
              <Field label={t("whatsapp.bookingClose")} name="bookingClose" type="time" defaultValue={settings.bookingClose} />
              <Field label={t("whatsapp.slotMinutes")} name="bookingSlotMinutes" type="number" defaultValue={String(settings.bookingSlotMinutes)} />
            </div>
            <label className="row">
              <input className="check" type="checkbox" name="remindersEnabled" defaultChecked={settings.remindersEnabled} />
              {t("whatsapp.remindersEnabled")}
            </label>
            <fieldset className="day-grid">
              <legend>{t("whatsapp.bookingDays")}</legend>
              {[
                ["1", "whatsapp.monday"],
                ["2", "whatsapp.tuesday"],
                ["3", "whatsapp.wednesday"],
                ["4", "whatsapp.thursday"],
                ["5", "whatsapp.friday"],
                ["6", "whatsapp.saturday"],
                ["7", "whatsapp.sunday"],
              ].map(([value, label]) => (
                <label key={value} className="row">
                  <input className="check" type="checkbox" name="bookingDay" value={value} defaultChecked={days.includes(value)} />
                  {t(label)}
                </label>
              ))}
            </fieldset>
            <p className="muted">{t("whatsapp.webhookHelp")}</p>
            <p className="setup-path">{webhookUrl}</p>
          </ActionForm>
        </div>
      ) : (
        <p className="muted">{t("whatsapp.configureHint")}</p>
      )}
      {canSimulate ? (
        <div className="card">
          <h2 className="heading">{t("whatsapp.simulate")}</h2>
          <p className="page-lead">{t("whatsapp.simulateLead")}</p>
          <ActionForm action={(form) => simulateWhatsAppAction(slug, form)} submitLabel={t("whatsapp.sendInbound")}>
            <Field label={t("common.phone")} name="phone" required />
            <Field label={t("whatsapp.message")} name="body" required />
          </ActionForm>
        </div>
      ) : null}
      <section className="stack">
        <h2 className="heading">{t("whatsapp.messages")}</h2>
        {messages.length === 0 ? <p className="muted">{t("whatsapp.noMessages")}</p> : null}
        <div className="message-list">
          {messages.map((message) => (
            <article key={message.id} className={`message-card ${message.direction === "inbound" ? "message-in" : "message-out"}`}>
              <div className="row">
                <strong>{message.direction === "inbound" ? t("whatsapp.inbound") : t("whatsapp.outbound")}</strong>
                <span className="muted">{message.patientLabel || message.phone}</span>
                <span className="muted">{statusLabel(t, message.status)}</span>
              </div>
              <p className="message-body">{message.body}</p>
              <p className="muted">{message.createdAt}</p>
            </article>
          ))}
        </div>
      </section>
      <section className="stack">
        <h2 className="heading">{t("whatsapp.reminders")}</h2>
        {reminders.length === 0 ? <p className="muted">{t("whatsapp.noReminders")}</p> : null}
        {reminders.map((reminder) => (
          <article key={reminder.id} className="card-sm row">
            <span>{reminder.patientLabel || t("whatsapp.reminders")}</span>
            <span>{statusLabel(t, reminder.status)}</span>
            <span className="muted">{reminder.createdAt}</span>
          </article>
        ))}
      </section>
    </div>
  );
}
