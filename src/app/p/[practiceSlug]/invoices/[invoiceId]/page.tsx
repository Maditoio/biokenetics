import { workspacePage, can, missing } from "@/lib/page";
import { getInvoice } from "@/lib/services/finance";
import { InvoiceDetail } from "@/components/invoice-panels";
import { Restricted } from "@/components/ui";
import { translate } from "@/lib/i18n";
import { formatMoney } from "@/lib/format";

export default async function InvoicePage({ params }: { params: Promise<{ practiceSlug: string; invoiceId: string }> }) {
  const { practiceSlug, invoiceId } = await params;
  const { workspace, prefs, messages } = await workspacePage(practiceSlug);
  if (!can(workspace, "invoices.read")) {
    return <Restricted title={translate(messages, "common.restrictedTitle")} lead={translate(messages, "common.restrictedLead")} />;
  }
  let detail;
  try {
    detail = await getInvoice(workspace, invoiceId);
  } catch (error) {
    missing(error);
  }
  const money = (cents: number) => formatMoney(cents, workspace.currency, prefs.locale);
  return (
    <InvoiceDetail
      slug={workspace.slug}
      invoice={{
        id: detail.invoice.id,
        number: detail.invoice.number,
        status: detail.invoice.status,
        invoiceDate: String(detail.invoice.invoiceDate),
        version: detail.invoice.version,
        patientId: detail.invoice.patientId,
      }}
      lines={detail.lines.map((line) => ({
        id: line.id,
        description: line.description,
        serviceDate: String(line.serviceDate),
        amountLabel: money(line.amountCents),
        amount: (line.amountCents / 100).toFixed(2),
        sessionId: line.treatmentSessionId ?? "",
      }))}
      payments={
        detail.canSeePayments
          ? detail.payments.map((payment) => ({
              id: payment.id,
              amountLabel: money(payment.amountCents),
              payerType: payment.payerType,
              method: payment.method,
              paidOn: String(payment.paidOn),
              reference: payment.reference,
              reversed: Boolean(payment.reversedAt),
            }))
          : []
      }
      claims={detail.claims.map((claim) => ({
        id: claim.id,
        reference: claim.reference,
        status: claim.status,
        history: claim.history.map((item) => ({
          id: item.id,
          toStatus: item.toStatus,
          note: item.note,
          createdAt: item.createdAt.toISOString(),
        })),
      }))}
      totals={{ total: money(detail.total), paid: money(detail.paid), balance: money(detail.balance) }}
      canIssue={can(workspace, "invoices.issue")}
      canVoid={can(workspace, "invoices.void")}
      canDelete={can(workspace, "invoices.delete_draft")}
      canPay={can(workspace, "payments.record")}
      canReverse={can(workspace, "payments.reverse")}
      canClaim={can(workspace, "payments.update_claim")}
      canEdit={can(workspace, "invoices.edit_draft")}
    />
  );
}
