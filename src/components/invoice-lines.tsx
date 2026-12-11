"use client";

import { useEffect, useState } from "react";
import { listLinkableSessionsAction } from "@/app/actions";
import { useT } from "./messages";

type Line = { key: string; description: string; serviceDate: string; amount: string; sessionId: string };

export function InvoiceLines({
  slug,
  patientId,
  initial,
}: {
  slug: string;
  patientId: string;
  initial?: { description: string; serviceDate: string; amount: string; sessionId: string }[];
}) {
  const t = useT();
  const [lines, setLines] = useState<Line[]>(
    initial?.length
      ? initial.map((line, index) => ({ ...line, key: String(index) }))
      : [{ key: "0", description: "", serviceDate: "", amount: "", sessionId: "" }],
  );
  const [sessions, setSessions] = useState<{ id: string; careDate: string; label: string }[]>([]);

  useEffect(() => {
    let active = true;
    const request = patientId ? listLinkableSessionsAction(slug, patientId) : Promise.resolve([]);
    request
      .then((rows) => {
        if (active) setSessions(rows);
      })
      .catch(() => {
        if (active) setSessions([]);
      });
    return () => {
      active = false;
    };
  }, [slug, patientId]);

  return (
    <div className="stack">
      <h2 className="heading">{t("invoice.lines")}</h2>
      {lines.map((line, index) => (
        <div key={line.key} className="card-sm stack">
          <div className="field">
            <label htmlFor={`description-${line.key}`}>{t("invoice.description")}</label>
            <input
              className="input"
              id={`description-${line.key}`}
              name="description"
              defaultValue={line.description}
              required={index === 0}
            />
          </div>
          <div className="field">
            <label htmlFor={`serviceDate-${line.key}`}>{t("invoice.serviceDate")}</label>
            <input className="input" id={`serviceDate-${line.key}`} name="serviceDate" type="date" defaultValue={line.serviceDate} />
          </div>
          <div className="field">
            <label htmlFor={`amount-${line.key}`}>{t("invoice.amount")}</label>
            <input className="input" id={`amount-${line.key}`} name="amount" defaultValue={line.amount} required={index === 0} />
          </div>
          <div className="field">
            <label htmlFor={`session-${line.key}`}>{t("invoice.linkSession")}</label>
            <select
              className="select"
              id={`session-${line.key}`}
              name="treatmentSessionId"
              value={line.sessionId}
              onChange={(event) =>
                setLines((current) => current.map((item) => (item.key === line.key ? { ...item, sessionId: event.target.value } : item)))
              }
            >
              <option value="">{t("invoice.noSession")}</option>
              {line.sessionId && !sessions.some((session) => session.id === line.sessionId) ? (
                <option value={line.sessionId}>{t("invoice.linkSession")}</option>
              ) : null}
              {sessions.map((session) => (
                <option key={session.id} value={session.id}>
                  {session.careDate} {session.label === session.careDate ? "" : session.label}
                </option>
              ))}
            </select>
          </div>
          {lines.length > 1 ? (
            <button className="btn btn-ghost btn-sm" type="button" onClick={() => setLines((current) => current.filter((item) => item.key !== line.key))}>
              {t("invoice.removeLine")}
            </button>
          ) : null}
        </div>
      ))}
      <button
        className="btn btn-secondary"
        type="button"
        onClick={() => setLines((current) => [...current, { key: String(Date.now()), description: "", serviceDate: "", amount: "", sessionId: "" }])}
      >
        {t("invoice.addLine")}
      </button>
    </div>
  );
}
