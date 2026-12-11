import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/access";
import { readPreferences } from "@/lib/preferences";
import { getMessages, translate } from "@/lib/i18n";
import { AccountChrome } from "@/components/account-chrome";
import { PreferenceControls } from "@/components/preferences";
import { SignOutButton } from "@/components/sign-out-button";
import Link from "next/link";

export default async function AccountPage() {
  const user = await getSessionUser();
  if (!user) redirect("/sign-in");
  const prefs = await readPreferences();
  const messages = getMessages(prefs.locale);
  return (
    <AccountChrome locale={prefs.locale}>
      <div className="card stack account-card">
        <h1 className="page-title">{translate(messages, "account.title")}</h1>
        <p className="page-lead">{translate(messages, "account.lead")}</p>
        <p>
          <strong>{user.name}</strong>
        </p>
        <p className="muted">{user.email}</p>
        <div className="settings-grid">
          <PreferenceControls locale={prefs.locale} theme={prefs.theme} font={prefs.font} labelled />
        </div>
        <div className="row">
          <Link className="btn btn-secondary" href="/account/security">
            {translate(messages, "auth.securityTitle")}
          </Link>
          <Link className="btn btn-ghost" href="/workspaces">
            {translate(messages, "account.workspaces")}
          </Link>
          <SignOutButton />
        </div>
      </div>
    </AccountChrome>
  );
}
