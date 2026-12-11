import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/access";
import { readPreferences } from "@/lib/preferences";
import { AccountChrome } from "@/components/account-chrome";
import { SecurityForm } from "@/components/auth-forms";

export default async function SecurityPage() {
  const user = await getSessionUser();
  if (!user) redirect("/sign-in");
  const prefs = await readPreferences();
  return (
    <AccountChrome locale={prefs.locale}>
      <div className="auth-card">
        <SecurityForm enabled={user.twoFactorEnabled} />
      </div>
    </AccountChrome>
  );
}
