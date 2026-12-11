import { workspacePage, can } from "@/lib/page";
import { listOutstandingClaims } from "@/lib/services/finance";
import { ClaimsList } from "@/components/invoice-panels";
import { Restricted } from "@/components/ui";
import { translate } from "@/lib/i18n";

export default async function ClaimsPage({ params }: { params: Promise<{ practiceSlug: string }> }) {
  const { practiceSlug } = await params;
  const { workspace, messages } = await workspacePage(practiceSlug);
  if (!can(workspace, "payments.read")) {
    return <Restricted title={translate(messages, "common.restrictedTitle")} lead={translate(messages, "common.restrictedLead")} />;
  }
  const rows = await listOutstandingClaims(workspace);
  return <ClaimsList slug={workspace.slug} rows={rows} />;
}
