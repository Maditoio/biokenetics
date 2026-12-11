import { redirect } from "next/navigation";
import { requireUser, isOperator, requiresMfa } from "@/lib/access";
import { readPreferences } from "@/lib/preferences";
import { getMessages, translate } from "@/lib/i18n";
import { WorkspaceShell } from "@/components/shell";

export default async function OperatorLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  if (!(await isOperator(user.id))) redirect("/");
  if ((await requiresMfa(user.id)) && !user.twoFactorEnabled) redirect("/account/security");
  const prefs = await readPreferences();
  const messages = getMessages(prefs.locale);
  return (
    <WorkspaceShell
      practiceName={translate(messages, "operator.title")}
      userName={user.name}
      userId={user.id}
      slug="operator"
      items={[
        { href: "/operator", label: translate(messages, "nav.operator"), icon: "operator" },
        { href: "/account", label: translate(messages, "account.title"), icon: "account" },
      ]}
      practices={[]}
      locale={prefs.locale}
      demo={process.env.APP_ENV !== "production"}
    >
      {children}
    </WorkspaceShell>
  );
}
