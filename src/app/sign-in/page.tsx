import { readPreferences } from "@/lib/preferences";
import { AuthChrome, SignInForm } from "@/components/auth-forms";

export default async function SignInPage() {
  const prefs = await readPreferences();
  return (
    <AuthChrome locale={prefs.locale} theme={prefs.theme} font={prefs.font}>
      <SignInForm />
    </AuthChrome>
  );
}
