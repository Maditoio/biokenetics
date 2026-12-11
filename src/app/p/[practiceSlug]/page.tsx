import Link from "next/link";
import { workspacePage, can } from "@/lib/page";
import { translate } from "@/lib/i18n";
import { listRecentPatients } from "@/lib/services/patients";
import { listAppointments } from "@/lib/services/schedule";
import { listInvoices } from "@/lib/services/finance";
import { formatDateTime, formatMoney, todayInZone } from "@/lib/format";
import { endOfZonedDay, startOfZonedDay } from "@/lib/timezone";

export default async function OverviewPage({ params }: { params: Promise<{ practiceSlug: string }> }) {
  const { practiceSlug } = await params;
  const { workspace, prefs, messages } = await workspacePage(practiceSlug);
  const today = todayInZone(workspace.timezone);
  const appointments = can(workspace, "appointments.read")
    ? (
        await listAppointments(workspace, {
          from: startOfZonedDay(today, workspace.timezone).toISOString(),
          to: endOfZonedDay(today, workspace.timezone).toISOString(),
        })
      ).filter((row) => row.status === "booked")
    : [];
  const patients = can(workspace, "patients.read") ? await listRecentPatients(workspace, 6) : [];
  const unpaid = can(workspace, "invoices.read") ? (await listInvoices(workspace, { unpaid: true })).slice(0, 6) : [];

  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">{translate(messages, "overview.title")}</h1>
          <p className="page-lead">{translate(messages, "overview.lead")}</p>
        </div>
      </div>
      {can(workspace, "appointments.read") ? (
        <section className="stack">
          <h2 className="heading">{translate(messages, "overview.today")}</h2>
          {appointments.length === 0 ? <p className="muted">{translate(messages, "overview.noToday")}</p> : null}
          <div className="grid-cards">
            {appointments.map((row) => (
              <Link key={row.id} href={`/p/${workspace.slug}/schedule`} className="card-sm card-link">
                <div className="primary-name">
                  {row.firstName} {row.surname}
                </div>
                <p className="muted">
                  {translate(messages, "common.fileId")} {row.fileId}
                </p>
                <p>{formatDateTime(row.startsAt, prefs.locale, workspace.timezone)}</p>
              </Link>
            ))}
          </div>
        </section>
      ) : null}
      {can(workspace, "patients.read") ? (
        <section className="stack">
          <h2 className="heading">{translate(messages, "overview.recent")}</h2>
          {patients.length === 0 ? <p className="muted">{translate(messages, "overview.noRecent")}</p> : null}
          <div className="grid-cards">
            {patients.map((row) => (
              <Link key={row.id} href={`/p/${workspace.slug}/patients/${row.id}`} className="card-sm card-link">
                <div className="primary-name">
                  {row.firstName} {row.surname}
                </div>
                <p className="muted">
                  {translate(messages, "common.fileId")} {row.fileId}
                </p>
              </Link>
            ))}
          </div>
        </section>
      ) : null}
      {can(workspace, "invoices.read") ? (
        <section className="stack">
          <h2 className="heading">{translate(messages, "overview.unpaid")}</h2>
          <div className="grid-cards">
            {unpaid.map((row) => (
              <Link key={row.id} href={`/p/${workspace.slug}/invoices/${row.id}`} className="card-sm card-link">
                <div className="stat-label">{row.number}</div>
                <div className="stat-value">{formatMoney(row.balance, workspace.currency, prefs.locale)}</div>
                <p className="muted">
                  {row.fileId} {row.firstName} {row.surname}
                </p>
              </Link>
            ))}
          </div>
        </section>
      ) : null}
    </>
  );
}
