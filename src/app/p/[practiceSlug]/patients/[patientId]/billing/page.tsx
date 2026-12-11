import Link from "next/link";
import { workspacePage, can, missing } from "@/lib/page";
import { getPatient } from "@/lib/services/patients";
import { listInvoices } from "@/lib/services/finance";
import { PatientNav } from "@/components/patient-nav";
import { Restricted, StatusPill } from "@/components/ui";
import { translate } from "@/lib/i18n";
import { formatMoney } from "@/lib/format";

export default async function PatientBillingPage({ params }: { params: Promise<{ practiceSlug: string; patientId: string }> }) {
  const { practiceSlug, patientId } = await params;
  const { workspace, prefs, messages } = await workspacePage(practiceSlug);
  if (!can(workspace, "invoices.read")) {
    return <Restricted title={translate(messages, "common.restrictedTitle")} lead={translate(messages, "common.restrictedLead")} />;
  }
  try {
    await getPatient(workspace, patientId);
  } catch (error) {
    missing(error);
  }
  const rows = await listInvoices(workspace, { patientId });
  return (
    <>
      <PatientNav workspace={workspace} patientId={patientId} messages={messages} current="billing" />
      <h1 className="page-title">{translate(messages, "invoice.patientInvoices")}</h1>
      <div className="stack">
        {rows.length === 0 ? <p className="muted">{translate(messages, "invoice.empty")}</p> : null}
        {rows.map((row) => (
          <Link key={row.id} href={`/p/${workspace.slug}/invoices/${row.id}`} className="card-sm card-link row">
            <strong>{row.number}</strong>
            <span>{formatMoney(row.balance, workspace.currency, prefs.locale)}</span>
            <StatusPill status={row.status} messages={messages} />
          </Link>
        ))}
      </div>
    </>
  );
}
