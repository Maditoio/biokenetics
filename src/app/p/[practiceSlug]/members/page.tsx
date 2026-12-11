import { workspacePage, can } from "@/lib/page";
import { listInvitations, listMembers, listRoles } from "@/lib/services/admin";
import { practiceCanResetAuthenticator } from "@/lib/services/authenticator";
import { MembersPanel } from "@/components/records-panels";
import { Restricted } from "@/components/ui";
import { translate } from "@/lib/i18n";

export default async function MembersPage({ params }: { params: Promise<{ practiceSlug: string }> }) {
  const { practiceSlug } = await params;
  const { workspace, messages } = await workspacePage(practiceSlug);
  if (!can(workspace, "admin.members.read")) {
    return <Restricted title={translate(messages, "common.restrictedTitle")} lead={translate(messages, "common.restrictedLead")} />;
  }
  const members = await listMembers(workspace);
  const invitations = await listInvitations(workspace);
  const roles = can(workspace, "admin.invite") || can(workspace, "admin.assign_role") ? await listRoles(workspace) : [];
  return (
    <MembersPanel
      slug={workspace.slug}
      members={members.map((member) => ({ ...member, grants: member.grants }))}
      invitations={invitations.map((item) => ({
        id: item.id,
        email: item.email,
        acceptedAt: item.acceptedAt ? item.acceptedAt.toISOString() : null,
        revokedAt: item.revokedAt ? item.revokedAt.toISOString() : null,
      }))}
      roles={roles.map((role) => ({ id: role.id, key: role.key, name: role.name }))}
      canInvite={can(workspace, "admin.invite")}
      canAssign={can(workspace, "admin.assign_role")}
      canSuspend={can(workspace, "admin.suspend")}
      canResetAuthenticator={practiceCanResetAuthenticator(workspace)}
      currentUserId={workspace.user.id}
      isOwner={workspace.roleKey === "owner"}
    />
  );
}
