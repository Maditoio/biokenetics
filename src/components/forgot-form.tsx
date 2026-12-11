"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { useT } from "./messages";

export function ForgotForm() {
  const t = useT();
  const [done, setDone] = useState(false);
  return (
    <form
      className="stack"
      onSubmit={async (event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        await authClient.requestPasswordReset({
          email: String(form.get("email") ?? ""),
          redirectTo: "/reset-password",
        });
        setDone(true);
      }}
    >
      <p className="page-lead">{t("auth.forgotLead")}</p>
      <div className="field">
        <label htmlFor="email">{t("auth.email")}</label>
        <input className="input" id="email" name="email" type="email" required />
      </div>
      {done ? <p className="banner">{t("auth.resetSent")}</p> : null}
      <button className="btn btn-primary" type="submit">
        {t("auth.sendReset")}
      </button>
    </form>
  );
}
