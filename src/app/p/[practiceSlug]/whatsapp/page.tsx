import { workspacePage, can } from "@/lib/page";
import { getWhatsAppSettings, listWhatsAppActivity } from "@/lib/services/whatsapp";
import { WhatsAppPanel } from "@/components/whatsapp-panel";
import { Restricted } from "@/components/ui";
import { translate } from "@/lib/i18n";
import { formatDateTime } from "@/lib/format";

export default async function WhatsAppPage({ params }: { params: Promise<{ practiceSlug: string }> }) {
  const { practiceSlug } = await params;
  const { workspace, prefs, messages } = await workspacePage(practiceSlug);
  if (!can(workspace, "appointments.read")) {
    return <Restricted title={translate(messages, "common.restrictedTitle")} lead={translate(messages, "common.restrictedLead")} />;
  }
  const settings = can(workspace, "admin.settings.edit") || can(workspace, "appointments.read")
    ? await getWhatsAppSettings(workspace)
    : null;
  const activity = await listWhatsAppActivity(workspace);
  if (!settings) {
    return <Restricted title={translate(messages, "common.restrictedTitle")} lead={translate(messages, "common.restrictedLead")} />;
  }
  return (
    <WhatsAppPanel
      slug={workspace.slug}
      canConfigure={can(workspace, "admin.settings.edit")}
      canSendDue={can(workspace, "appointments.edit") || can(workspace, "admin.settings.edit")}
      webhookUrl={`${(process.env.APP_BASE_URL ?? "").replace(/\/$/, "")}/api/whatsapp/webhook`}
      canSimulate={process.env.APP_ENV !== "production" && (can(workspace, "appointments.edit") || can(workspace, "admin.settings.edit"))}
      settings={settings}
      messages={activity.messages.map((message) => ({
        id: message.id,
        direction: message.direction,
        phone: message.phone,
        body: message.body,
        status: message.status,
        createdAt: formatDateTime(message.createdAt, prefs.locale, workspace.timezone),
        patientLabel: message.patientLabel,
      }))}
      reminders={activity.reminders.map((reminder) => ({
        id: reminder.id,
        status: reminder.status,
        createdAt: formatDateTime(reminder.createdAt, prefs.locale, workspace.timezone),
        patientLabel: reminder.patientLabel,
      }))}
    />
  );
}
