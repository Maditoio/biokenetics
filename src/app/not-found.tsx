import { readPreferences } from "@/lib/preferences";
import { getMessages, translate } from "@/lib/i18n";

export default async function NotFound() {
  const prefs = await readPreferences();
  const messages = getMessages(prefs.locale);
  return (
    <div className="auth-screen">
      <div className="auth-card">
        <h1 className="page-title">{translate(messages, "common.notFoundTitle")}</h1>
        <p className="page-lead">{translate(messages, "common.notFoundLead")}</p>
      </div>
    </div>
  );
}
