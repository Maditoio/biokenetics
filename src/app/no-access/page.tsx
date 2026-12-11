import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/access";
import { readPreferences } from "@/lib/preferences";
import { getMessages, translate } from "@/lib/i18n";
import { AccountChrome } from "@/components/account-chrome";

export default async function NoAccessPage() {
  const user = await getSessionUser();
  if (!user) redirect("/sign-in");
  const prefs = await readPreferences();
  const messages = getMessages(prefs.locale);
  return (
    <AccountChrome locale={prefs.locale}>
      <div className="auth-card">
        <h1 className="page-title">{translate(messages, "auth.noAccessTitle")}</h1>
        <p className="page-lead">{translate(messages, "auth.noAccessLead")}</p>
      </div>
    </AccountChrome>
  );
}
