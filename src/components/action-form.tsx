"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useT } from "./messages";
import type { ActionResult } from "@/lib/errors";

export function ActionForm({
  action,
  children,
  submitLabel,
  onSuccess,
  onDirty,
  matchBase,
}: {
  action: (form: FormData) => Promise<ActionResult>;
  children: React.ReactNode;
  submitLabel: string;
  onSuccess?: (result: Extract<ActionResult, { ok: true }>) => void;
  onDirty?: () => void;
  matchBase?: string;
}) {
  const t = useT();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [extra, setExtra] = useState<string | null>(null);
  const [matches, setMatches] = useState<{ id: string; fileId: string; name: string }[]>([]);
  const [pending, setPending] = useState(false);

  return (
    <form
      className="stack"
      onChange={onDirty}
      onSubmit={async (event) => {
        event.preventDefault();
        if (pending) return;
        setPending(true);
        setError(null);
        const form = new FormData(event.currentTarget);
        const result = await action(form);
        setPending(false);
        if (!result.ok) {
          setError(result.error);
          setMatches(result.matches ?? []);
          return;
        }
        setMessage(result.message ?? "common.saved");
        setExtra(result.extra ?? null);
        setMatches([]);
        onSuccess?.(result);
        router.refresh();
      }}
    >
      {children}
      {error ? <p className="field-error">{t(error)}</p> : null}
      {matches.length ? (
        <div className="stack">
          <p className="muted">{t("patients.matches")}</p>
          {matches.map((match) => (
            <p key={match.id}>
              {matchBase ? (
                <a href={`${matchBase}/${match.id}`}>
                  {match.fileId} {match.name}
                </a>
              ) : (
                <>
                  {match.fileId} {match.name}
                </>
              )}
            </p>
          ))}
          <label className="row">
            <input className="check" type="checkbox" name="confirmDuplicate" />
            {t("patients.confirmDuplicate")}
          </label>
        </div>
      ) : null}
      {message ? <p className="banner banner-success">{t(message)}</p> : null}
      {extra ? (
        <p className="banner">
          {t("members.inviteLink")}: {extra}
        </p>
      ) : null}
      <div className="form-actions">
        <button className="btn btn-primary" type="submit" disabled={pending}>
          {submitLabel}
        </button>
      </div>
    </form>
  );
}

export function Field({
  label,
  name,
  type = "text",
  required,
  defaultValue,
  children,
}: {
  label: string;
  name: string;
  type?: string;
  required?: boolean;
  defaultValue?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="field">
      <label htmlFor={name}>{label}</label>
      {children ?? <input className="input" id={name} name={name} type={type} required={required} defaultValue={defaultValue} />}
    </div>
  );
}

export function Area({ label, name, defaultValue }: { label: string; name: string; defaultValue?: string }) {
  return (
    <div className="field">
      <label htmlFor={name}>{label}</label>
      <textarea className="textarea" id={name} name={name} defaultValue={defaultValue} />
    </div>
  );
}
