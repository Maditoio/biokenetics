import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser, listMemberships } from "@/lib/access";
import { readPreferences } from "@/lib/preferences";
import { getMessages, translate } from "@/lib/i18n";
import { AccountChrome } from "@/components/account-chrome";

export default async function WorkspacesPage() {
  const user = await requireUser();
  const memberships = (await listMemberships(user.id)).filter((item) => item.status === "active");
  if (memberships.length === 0) redirect("/no-access");
  if (memberships.length === 1) redirect(`/p/${memberships[0].slug}`);
  const prefs = await readPreferences();
  const messages = getMessages(prefs.locale);
  return (
    <AccountChrome locale={prefs.locale} homeHref="/workspaces">
      <div className="auth-card">
        <h1 className="page-title">{translate(messages, "auth.pickerTitle")}</h1>
        <p className="page-lead">{translate(messages, "auth.pickerLead")}</p>
        <div className="stack">
          {memberships.map((item) => (
            <Link key={item.slug} className="btn btn-secondary" href={`/p/${item.slug}`}>
              {item.name}
            </Link>
          ))}
        </div>
      </div>
    </AccountChrome>
  );
}
