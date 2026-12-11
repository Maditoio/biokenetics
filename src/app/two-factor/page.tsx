import { readPreferences } from "@/lib/preferences";
import { AuthChrome, TwoFactorForm } from "@/components/auth-forms";

export default async function TwoFactorPage() {
  const prefs = await readPreferences();
  return (
    <AuthChrome locale={prefs.locale} theme={prefs.theme} font={prefs.font}>
      <TwoFactorForm />
    </AuthChrome>
  );
}
