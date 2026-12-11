import { readPreferences } from "@/lib/preferences";
import { getMessages, translate } from "@/lib/i18n";
import { AuthChrome } from "@/components/auth-forms";
import { ForgotForm } from "@/components/forgot-form";

export default async function ForgotPage() {
  const prefs = await readPreferences();
  const messages = getMessages(prefs.locale);
  return (
    <AuthChrome locale={prefs.locale} theme={prefs.theme} font={prefs.font}>
      <h1 className="page-title">{translate(messages, "auth.forgotTitle")}</h1>
      <ForgotForm />
    </AuthChrome>
  );
}
