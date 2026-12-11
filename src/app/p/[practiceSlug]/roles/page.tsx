import { workspacePage, can } from "@/lib/page";
import { listRoles } from "@/lib/services/admin";
import { RolesPanel } from "@/components/records-panels";
import { Restricted } from "@/components/ui";
import { translate } from "@/lib/i18n";

export default async function RolesPage({ params }: { params: Promise<{ practiceSlug: string }> }) {
  const { practiceSlug } = await params;
  const { workspace, messages } = await workspacePage(practiceSlug);
  if (!can(workspace, "admin.roles.manage")) {
    return <Restricted title={translate(messages, "common.restrictedTitle")} lead={translate(messages, "common.restrictedLead")} />;
  }
  const roles = await listRoles(workspace);
  return <RolesPanel slug={workspace.slug} roles={roles.map((role) => ({ id: role.id, key: role.key, name: role.name, protected: role.protected }))} />;
}
