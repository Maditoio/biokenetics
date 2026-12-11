import { readPreferences } from "@/lib/preferences";
import { getMessages, translate } from "@/lib/i18n";
import { lookupInvitation } from "@/lib/services/admin";
import { AuthChrome } from "@/components/auth-forms";
import { InviteForm } from "@/components/invite-form";

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const prefs = await readPreferences();
  const messages = getMessages(prefs.locale);
  const invitation = await lookupInvitation(token);
  const valid = invitation && !invitation.revoked_at && !invitation.accepted_at && new Date(invitation.expires_at) >= new Date();
  return (
    <AuthChrome locale={prefs.locale} theme={prefs.theme} font={prefs.font}>
      <h1 className="page-title">{translate(messages, "auth.inviteTitle")}</h1>
      {valid ? <InviteForm token={token} email={invitation.email} /> : <p>{translate(messages, "auth.inviteInvalid")}</p>}
    </AuthChrome>
  );
}
