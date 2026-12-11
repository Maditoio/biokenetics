"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { useT } from "./messages";

export function ResetForm({ token }: { token: string }) {
  const t = useT();
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="stack"
      onSubmit={async (event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const result = await authClient.resetPassword({
          newPassword: String(form.get("password") ?? ""),
          token,
        });
        if (result.error) {
          setError("errors.generic");
          return;
        }
        setDone(true);
      }}
    >
      <h1 className="page-title">{t("auth.resetTitle")}</h1>
      <div className="field">
        <label htmlFor="password">{t("auth.newPassword")}</label>
        <input className="input" id="password" name="password" type="password" required minLength={10} />
      </div>
      {error ? <p className="field-error">{t(error)}</p> : null}
      {done ? <p className="banner banner-success">{t("common.saved")}</p> : null}
      <button className="btn btn-primary" type="submit">
        {t("auth.savePassword")}
      </button>
    </form>
  );
}
