import { redirect } from "next/navigation";
import { requireUser, isOperator, requiresMfa } from "@/lib/access";
import { listPracticesForOperator } from "@/lib/services/admin";
import { readPreferences } from "@/lib/preferences";
import { getMessages, translate } from "@/lib/i18n";
import { OperatorForm } from "@/components/operator-form";
import { OperatorUserLookup } from "@/components/operator-users";
import { formatDate } from "@/lib/format";

export default async function OperatorPage() {
  const user = await requireUser();
  if (!(await isOperator(user.id))) redirect("/");
  if ((await requiresMfa(user.id)) && !user.twoFactorEnabled) redirect("/account/security");
  const prefs = await readPreferences();
  const messages = getMessages(prefs.locale);
  const practices = await listPracticesForOperator(user.id);
  return (
    <>
      <div className="page-header">
        <div>
          <h1 className="page-title">{translate(messages, "operator.title")}</h1>
          <p className="page-lead">{translate(messages, "operator.lead")}</p>
        </div>
      </div>
      <div className="grid-cards">
        <div className="card-sm">
          <div className="stat-label">{translate(messages, "operator.practiceCount")}</div>
          <div className="stat-value">{practices.length}</div>
        </div>
        <div className="card-sm">
          <div className="stat-label">{translate(messages, "operator.signedIn")}</div>
          <div className="stat-value operator-name">{user.name}</div>
        </div>
      </div>
      <div className="card">
        <h2 className="heading">{translate(messages, "operator.create")}</h2>
        <p className="page-lead">{translate(messages, "operator.createLead")}</p>
        <OperatorForm />
      </div>
      <OperatorUserLookup currentUserId={user.id} />
      <section className="stack">
        <h2 className="heading">{translate(messages, "operator.practices")}</h2>
        {practices.length === 0 ? <p className="muted">{translate(messages, "operator.empty")}</p> : null}
        <div className="grid-cards">
          {practices.map((practice) => (
            <article key={practice.id} className="card-sm stack">
              <strong>{practice.name}</strong>
              <p className="muted">{practice.slug}</p>
              <p className="muted">
                {translate(messages, "operator.created")} {formatDate(practice.createdAt, prefs.locale, "Africa/Johannesburg")}
              </p>
            </article>
          ))}
        </div>
      </section>
    </>
  );
}
