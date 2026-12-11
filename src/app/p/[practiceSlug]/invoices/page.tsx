import { workspacePage, can } from "@/lib/page";
import { listInvoices } from "@/lib/services/finance";
import { InvoiceList } from "@/components/invoice-panels";
import { Restricted } from "@/components/ui";
import { translate } from "@/lib/i18n";
import { formatMoney } from "@/lib/format";

export default async function InvoicesPage({
  params,
  searchParams,
}: {
  params: Promise<{ practiceSlug: string }>;
  searchParams: Promise<{ unpaid?: string; q?: string; from?: string; to?: string }>;
}) {
  const { practiceSlug } = await params;
  const query = await searchParams;
  const { workspace, prefs, messages } = await workspacePage(practiceSlug);
  if (!can(workspace, "invoices.read")) {
    return <Restricted title={translate(messages, "common.restrictedTitle")} lead={translate(messages, "common.restrictedLead")} />;
  }
  const rows = (await listInvoices(workspace, { unpaid: query.unpaid === "1", from: query.from, to: query.to })).filter((row) => {
    const q = (query.q ?? "").trim().toLowerCase();
    if (!q) return true;
    return `${row.fileId} ${row.firstName} ${row.surname} ${row.number}`.toLowerCase().includes(q);
  });
  return (
    <InvoiceList
      slug={workspace.slug}
      canCreate={can(workspace, "invoices.create")}
      canExport={can(workspace, "reports.export")}
      unpaid={query.unpaid === "1"}
      query={query.q ?? ""}
      from={query.from ?? ""}
      to={query.to ?? ""}
      canSelectPatient={can(workspace, "patients.read")}
      rows={rows.map((row) => ({
        id: row.id,
        number: row.number,
        invoiceDate: row.invoiceDate,
        status: row.status,
        fileId: row.fileId,
        firstName: row.firstName,
        surname: row.surname,
        totalLabel: formatMoney(row.total, workspace.currency, prefs.locale),
        balanceLabel: formatMoney(row.balance, workspace.currency, prefs.locale),
      }))}
    />
  );
}
