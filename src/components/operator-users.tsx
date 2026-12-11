"use client";

import { useState } from "react";
import { resetOperatorAuthenticatorAction, searchOperatorUsersAction } from "@/app/actions";
import { ActionForm } from "./action-form";
import { useT } from "./messages";

type Match = { id: string; name: string; email: string; twoFactorEnabled: boolean };

export function OperatorUserLookup({ currentUserId }: { currentUserId: string }) {
  const t = useT();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Match[]>([]);
  const [searched, setSearched] = useState(false);
  const [pending, setPending] = useState(false);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [successId, setSuccessId] = useState<string | null>(null);

  async function runSearch(value: string) {
    const trimmed = value.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setSearched(false);
      return;
    }
    setPending(true);
    const next = await searchOperatorUsersAction(trimmed);
    setResults(next);
    setSearched(true);
    setPending(false);
    setConfirmId(null);
    setSuccessId(null);
  }

  return (
    <section className="stack">
      <h2 className="heading">{t("operator.resetAuthenticatorTitle")}</h2>
      <p className="page-lead">{t("operator.resetAuthenticatorLead")}</p>
      <form
        className="stack"
        onSubmit={async (event) => {
          event.preventDefault();
          await runSearch(query);
        }}
      >
        <div className="field">
          <label htmlFor="operator-user-search">{t("operator.searchUsers")}</label>
          <input
            className="input"
            id="operator-user-search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("operator.searchPlaceholder")}
            autoComplete="off"
          />
        </div>
        <div className="form-actions">
          <button className="btn btn-secondary" type="submit" disabled={pending}>
            {t("common.search")}
          </button>
        </div>
      </form>
      {!searched ? <p className="muted">{t("operator.searchPrompt")}</p> : null}
      {searched && results.length === 0 ? <p className="muted">{t("operator.noUsers")}</p> : null}
      {results.length ? (
        <div className="grid-cards">
          {results.map((match) => (
            <article key={match.id} className="card-sm stack">
              <strong>{match.name}</strong>
              <p className="muted">{match.email}</p>
              <p className="muted">{match.twoFactorEnabled ? t("operator.mfaEnabled") : t("operator.mfaDisabled")}</p>
              {successId === match.id ? <p className="banner banner-success">{t("operator.resetAuthenticatorSuccess")}</p> : null}
              {match.id === currentUserId ? (
                <p className="muted">{t("operator.resetAuthenticatorSelfHint")}</p>
              ) : confirmId === match.id ? (
                <ActionForm
                  action={async (form) => {
                    const result = await resetOperatorAuthenticatorAction(match.id, form);
                    if (result.ok) {
                      setResults((current) =>
                        current.map((item) => (item.id === match.id ? { ...item, twoFactorEnabled: false } : item)),
                      );
                      setConfirmId(null);
                      setSuccessId(match.id);
                    }
                    return result;
                  }}
                  submitLabel={t("operator.resetAuthenticatorConfirm")}
                >
                  <p>{t("operator.resetAuthenticatorConfirmLead")}</p>
                  <label className="row">
                    <input className="check" type="checkbox" name="confirm" value="yes" required />
                    {t("operator.resetAuthenticatorConfirm")}
                  </label>
                  <button className="btn btn-ghost btn-sm" type="button" onClick={() => setConfirmId(null)}>
                    {t("common.cancel")}
                  </button>
                </ActionForm>
              ) : (
                <button className="btn btn-secondary btn-sm" type="button" onClick={() => setConfirmId(match.id)}>
                  {t("operator.resetAuthenticator")}
                </button>
              )}
            </article>
          ))}
        </div>
      ) : null}
    </section>
  );
}
