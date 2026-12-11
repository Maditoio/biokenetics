import { workspacePage, can } from "@/lib/page";
import { listRoles } from "@/lib/services/admin";
import { RoleEditor } from "@/components/role-editor";
import { Restricted } from "@/components/ui";
import { translate, roleLabel } from "@/lib/i18n";
import { notFound } from "next/navigation";

export default async function RolePage({ params }: { params: Promise<{ practiceSlug: string; roleId: string }> }) {
  const { practiceSlug, roleId } = await params;
  const { workspace, messages } = await workspacePage(practiceSlug);
  if (!can(workspace, "admin.roles.manage")) {
    return <Restricted title={translate(messages, "common.restrictedTitle")} lead={translate(messages, "common.restrictedLead")} />;
  }
  const roles = await listRoles(workspace);
  const role = roles.find((item) => item.id === roleId);
  if (!role) notFound();
  return (
    <>
      <h1 className="page-title">{roleLabel(messages, role.key, role.name)}</h1>
      <p className="page-lead">{translate(messages, "roles.grants")}</p>
      <RoleEditor slug={workspace.slug} roleId={role.id} grants={role.grants} locked={role.protected} />
    </>
  );
}
