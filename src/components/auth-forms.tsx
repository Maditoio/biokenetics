"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { useT } from "./messages";
import { routeAfterSignIn } from "@/app/actions";
import { MfaQr, setupKeyFromUri } from "./mfa-qr";

export function AuthChrome({
  children,
}: {
  locale?: string;
  theme?: string;
  font?: string;
  children: React.ReactNode;
}) {
  const t = useT();
  return (
    <div className="auth-screen">
      <div className="auth-card">
        <div className="auth-brand">
          <span className="auth-mark" aria-hidden="true" />
          <span className="brand-name">{t("app.name")}</span>
        </div>
        {children}
      </div>
    </div>
  );
}

export function SignInForm() {
  const t = useT();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  return (
    <form
      className="stack"
      onSubmit={async (event) => {
        event.preventDefault();
        if (pending) return;
        setPending(true);
        setError(null);
        const form = new FormData(event.currentTarget);
        const result = await authClient.signIn.email({
          email: String(form.get("email") ?? ""),
          password: String(form.get("password") ?? ""),
        });
        setPending(false);
        if (result.error) {
          setError("auth.invalidCredentials");
          return;
        }
        if (result.data && "twoFactorRedirect" in result.data && result.data.twoFactorRedirect) {
          router.push("/two-factor");
          return;
        }
        const next = await routeAfterSignIn();
        router.push(next);
        router.refresh();
      }}
    >
      <h1 className="page-title">{t("auth.signInTitle")}</h1>
      <p className="page-lead">{t("auth.signInLead")}</p>
      <div className="field">
        <label htmlFor="email">{t("auth.email")}</label>
        <input className="input" id="email" name="email" type="email" required autoComplete="username" />
      </div>
      <div className="field">
        <label htmlFor="password">{t("auth.password")}</label>
        <input className="input" id="password" name="password" type="password" required autoComplete="current-password" />
      </div>
      {error ? <p className="field-error">{t(error)}</p> : null}
      <button className="btn btn-primary" type="submit" disabled={pending}>
        {t("auth.signIn")}
      </button>
      <a href="/forgot-password">{t("auth.forgot")}</a>
    </form>
  );
}

export function TwoFactorForm() {
  const t = useT();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="stack"
      onSubmit={async (event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const result = await authClient.twoFactor.verifyTotp({ code: String(form.get("code") ?? "") });
        if (result.error) {
          setError("auth.invalidCredentials");
          return;
        }
        const next = await routeAfterSignIn();
        router.push(next);
        router.refresh();
      }}
    >
      <h1 className="page-title">{t("auth.twoFactorTitle")}</h1>
      <p className="page-lead">{t("auth.twoFactorLead")}</p>
      <div className="field">
        <label htmlFor="code">{t("auth.code")}</label>
        <input className="input" id="code" name="code" inputMode="numeric" required />
      </div>
      {error ? <p className="field-error">{t(error)}</p> : null}
      <button className="btn btn-primary" type="submit">
        {t("auth.verify")}
      </button>
    </form>
  );
}

export function SecurityForm({ enabled }: { enabled: boolean }) {
  const t = useT();
  const [uri, setUri] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  if (enabled && !uri) {
    return (
      <div className="stack">
        <h1 className="page-title">{t("auth.securityTitle")}</h1>
        <p>{t("auth.mfaEnabled")}</p>
        <Link className="btn btn-primary" href="/">
          {t("auth.openWorkspace")}
        </Link>
      </div>
    );
  }
  return (
    <div className="stack">
      <h1 className="page-title">{t("auth.securityTitle")}</h1>
      <p className="page-lead">{t("auth.securityLead")}</p>
      {!uri ? (
        <form
          className="stack"
          onSubmit={async (event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            const result = await authClient.twoFactor.enable({ password: String(form.get("password") ?? "") });
            if (result.error || !result.data) {
              setError("errors.generic");
              return;
            }
            if (!("totpURI" in result.data) || !result.data.totpURI) {
              setError("errors.generic");
              return;
            }
            setUri(result.data.totpURI);
          }}
        >
          <div className="field">
            <label htmlFor="password">{t("auth.confirmPassword")}</label>
            <input className="input" id="password" name="password" type="password" required />
          </div>
          {error ? <p className="field-error">{t(error)}</p> : null}
          <button className="btn btn-primary" type="submit">
            {t("auth.enableMfa")}
          </button>
        </form>
      ) : (
        <form
          className="stack"
          onSubmit={async (event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            const result = await authClient.twoFactor.verifyTotp({ code: String(form.get("code") ?? "") });
            if (result.error) {
              setError("auth.invalidCredentials");
              return;
            }
            router.push("/");
            router.refresh();
          }}
        >
          <p>{t("auth.mfaScan")}</p>
          <MfaQr value={uri} label={t("auth.mfaQrName")} />
          <p className="muted">{t("auth.mfaManual")}</p>
          <p className="muted">{t("auth.mfaSecret")}</p>
          <p className="mfa-setup-key">{setupKeyFromUri(uri)}</p>
          <div className="field">
            <label htmlFor="code">{t("auth.code")}</label>
            <input className="input" id="code" name="code" required />
          </div>
          {error ? <p className="field-error">{t(error)}</p> : null}
          <button className="btn btn-primary" type="submit">
            {t("auth.verify")}
          </button>
        </form>
      )}
    </div>
  );
}
