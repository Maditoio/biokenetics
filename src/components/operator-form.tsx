"use client";

import { createPracticeAction } from "@/app/actions";
import { ActionForm, Field } from "./action-form";
import { useT } from "./messages";

export function OperatorForm() {
  const t = useT();
  return (
    <ActionForm action={createPracticeAction} submitLabel={t("operator.create")}>
      <Field label={t("operator.name")} name="name" required />
      <Field label={t("operator.slug")} name="slug" required />
      <Field label={t("operator.ownerEmail")} name="ownerEmail" type="email" required />
    </ActionForm>
  );
}
