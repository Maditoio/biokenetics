import { workspacePage, can } from "@/lib/page";
import { getSettings } from "@/lib/services/admin";
import { SettingsForm } from "@/components/records-panels";
import { Restricted } from "@/components/ui";
import { translate } from "@/lib/i18n";

export default async function SettingsPage({ params }: { params: Promise<{ practiceSlug: string }> }) {
  const { practiceSlug } = await params;
  const { workspace, messages } = await workspacePage(practiceSlug);
  if (!can(workspace, "admin.settings.edit")) {
    return <Restricted title={translate(messages, "common.restrictedTitle")} lead={translate(messages, "common.restrictedLead")} />;
  }
  const settings = await getSettings(workspace);
  if (!settings) {
    return <Restricted title={translate(messages, "common.notFoundTitle")} lead={translate(messages, "common.notFoundLead")} />;
  }
  return (
    <>
      <h1 className="page-title">{translate(messages, "settings.title")}</h1>
      <p className="page-lead">{translate(messages, "settings.lead")}</p>
      <SettingsForm
        slug={workspace.slug}
        settings={{
          displayName: settings.displayName,
          timezone: settings.timezone,
          currency: settings.currency,
          invoicePrefix: settings.invoicePrefix,
          fileSizeLimit: settings.fileSizeLimit,
          address: settings.address,
          phone: settings.phone,
          email: settings.email,
          invoiceFooter: settings.invoiceFooter,
        }}
      />
    </>
  );
}
