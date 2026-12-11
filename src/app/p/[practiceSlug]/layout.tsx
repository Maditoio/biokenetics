import { requireWorkspace, can, listMemberships } from "@/lib/access";
import { readPreferences } from "@/lib/preferences";
import { getMessages, translate } from "@/lib/i18n";
import { WorkspaceShell } from "@/components/shell";

export default async function PracticeLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ practiceSlug: string }>;
}) {
  const { practiceSlug } = await params;
  const workspace = await requireWorkspace(practiceSlug);
  const prefs = await readPreferences();
  const messages = getMessages(prefs.locale);
  const memberships = (await listMemberships(workspace.user.id)).filter((item) => item.status === "active");
  const base = `/p/${workspace.slug}`;
  const items = [
    { href: base, label: translate(messages, "nav.overview"), icon: "overview" as const, show: true },
    { href: `${base}/patients`, label: translate(messages, "nav.patients"), icon: "patients" as const, show: can(workspace, "patients.read") },
    { href: `${base}/schedule`, label: translate(messages, "nav.schedule"), icon: "schedule" as const, show: can(workspace, "appointments.read") },
    { href: `${base}/invoices`, label: translate(messages, "nav.invoices"), icon: "invoices" as const, show: can(workspace, "invoices.read") },
    { href: `${base}/claims`, label: translate(messages, "nav.claims"), icon: "claims" as const, show: can(workspace, "payments.read") },
    { href: `${base}/members`, label: translate(messages, "nav.members"), icon: "members" as const, show: can(workspace, "admin.members.read") },
    { href: `${base}/roles`, label: translate(messages, "nav.roles"), icon: "roles" as const, show: can(workspace, "admin.roles.manage") },
    { href: `${base}/settings`, label: translate(messages, "nav.settings"), icon: "settings" as const, show: can(workspace, "admin.settings.edit") },
    { href: `${base}/audit`, label: translate(messages, "nav.audit"), icon: "audit" as const, show: can(workspace, "admin.audit.read") },
    { href: `${base}/whatsapp`, label: translate(messages, "nav.whatsapp"), icon: "whatsapp" as const, show: can(workspace, "appointments.read") },
  ]
    .filter((item) => item.show)
    .map(({ href, label, icon }) => ({ href, label, icon }));

  return (
    <WorkspaceShell
      practiceName={workspace.displayName}
      userName={workspace.user.name}
      userId={workspace.user.id}
      slug={workspace.slug}
      items={items}
      practices={memberships.map((item) => ({ slug: item.slug, name: item.name }))}
      locale={prefs.locale}
      demo={process.env.APP_ENV !== "production"}
    >
      {children}
    </WorkspaceShell>
  );
}
