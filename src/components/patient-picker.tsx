"use client";

import { useId, useRef, useState } from "react";
import { searchPatientOptionsAction } from "@/app/actions";
import { useT } from "./messages";

export type PatientOption = {
  id: string;
  fileId: string;
  firstName: string;
  surname: string;
};

export function PatientPicker({
  slug,
  selected,
  onSelect,
}: {
  slug: string;
  selected?: PatientOption | null;
  onSelect?: (patient: PatientOption | null) => void;
}) {
  const t = useT();
  const searchId = useId();
  const timer = useRef<number | null>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PatientOption[]>([]);
  const [current, setCurrent] = useState<PatientOption | null>(selected ?? null);
  const [searched, setSearched] = useState(false);
  const [pending, setPending] = useState(false);

  function onQueryChange(value: string) {
    setQuery(value);
    const q = value.trim();
    if (timer.current) window.clearTimeout(timer.current);
    if (!q) {
      setResults([]);
      setSearched(false);
      setPending(false);
      return;
    }
    setPending(true);
    timer.current = window.setTimeout(async () => {
      const next = await searchPatientOptionsAction(slug, q);
      setResults(next);
      setSearched(true);
      setPending(false);
    }, 250);
  }

  return (
    <div className="patient-picker">
      <div className="field">
        <label htmlFor={searchId}>{t("common.patient")}</label>
        <input
          className="input"
          id={searchId}
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.preventDefault();
          }}
          placeholder={t("patients.searchPlaceholder")}
          autoComplete="off"
        />
        <p className="muted">{t("patients.pickerHint")}</p>
      </div>
      <input type="hidden" name="patientId" value={current?.id ?? ""} />
      <input
        className="sr-only"
        tabIndex={-1}
        required
        value={current?.id ?? ""}
        onChange={() => undefined}
        aria-label={t("patients.choosePatient")}
      />
      {current ? (
        <div className="patient-picker-selected">
          <span className="muted">{t("patients.selectedPatient")}</span>
          <strong>
            {current.fileId} {current.firstName} {current.surname}
          </strong>
        </div>
      ) : (
        <p className="muted">{t("patients.pickerEmpty")}</p>
      )}
      {pending ? <p className="muted">{t("common.loading")}</p> : null}
      {searched && !pending && results.length === 0 ? <p className="muted">{t("patients.pickerNoResults")}</p> : null}
      {results.length > 0 ? (
        <div className="patient-picker-results" role="listbox" aria-label={t("patients.matches")}>
          {results.map((patient) => (
            <button
              key={patient.id}
              type="button"
              className={`patient-picker-option${current?.id === patient.id ? " is-selected" : ""}`}
              onClick={() => {
                setCurrent(patient);
                onSelect?.(patient);
              }}
            >
              {patient.fileId} {patient.firstName} {patient.surname}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
