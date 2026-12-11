"use client";

import { useRouter } from "next/navigation";
import { acceptInvitationAction } from "@/app/actions";
import { ActionForm, Field } from "./action-form";
import { useT } from "./messages";

export function InviteForm({ token, email }: { token: string; email: string }) {
  const t = useT();
  const router = useRouter();
  return (
    <ActionForm
      action={(form) => acceptInvitationAction(token, form)}
      submitLabel={t("auth.accept")}
      onSuccess={() => {
        router.push("/sign-in");
        router.refresh();
      }}
    >
      <p className="page-lead">{t("auth.inviteLead")}</p>
      <p>{email}</p>
      <Field label={t("auth.name")} name="name" />
      <Field label={t("auth.password")} name="password" type="password" />
    </ActionForm>
  );
}
