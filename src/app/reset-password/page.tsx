import { readPreferences } from "@/lib/preferences";
import { AuthChrome } from "@/components/auth-forms";
import { ResetForm } from "@/components/reset-form";

export default async function ResetPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const prefs = await readPreferences();
  const params = await searchParams;
  return (
    <AuthChrome locale={prefs.locale} theme={prefs.theme} font={prefs.font}>
      <ResetForm token={params.token ?? ""} />
    </AuthChrome>
  );
}
