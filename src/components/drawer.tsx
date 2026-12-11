"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useT } from "./messages";

export function Drawer({
  open,
  title,
  onClose,
  children,
  footer,
  dirty,
  wide,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  dirty?: boolean;
  wide?: boolean;
}) {
  const t = useT();
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const previous = useRef<HTMLElement | null>(null);
  const [confirm, setConfirm] = useState(false);

  useEffect(() => {
    if (!open) return;
    previous.current = document.activeElement as HTMLElement;
    const panel = panelRef.current;
    const focusable = panel?.querySelector<HTMLElement>("button, input, select, textarea, a");
    focusable?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        requestClose();
      }
      if (event.key !== "Tab" || !panel) return;
      const items = [...panel.querySelectorAll<HTMLElement>("button, input, select, textarea, a[href]")].filter(
        (item) => !item.hasAttribute("disabled"),
      );
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      previous.current?.focus();
    };
    // requestClose closes over current dirty state through the handler below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, dirty]);

  function requestClose() {
    if (dirty) {
      setConfirm(true);
      return;
    }
    onClose();
  }

  if (!open) return null;

  return (
    <div className="drawer-root">
      <div className="drawer-overlay" onClick={requestClose} />
      <div
        ref={panelRef}
        className={`drawer-panel${wide ? " drawer-wide" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className="drawer-header">
          <h2 id={titleId} className="heading">
            {title}
          </h2>
          <button type="button" className="btn-icon" onClick={requestClose} aria-label={t("common.close")}>
            ×
          </button>
        </div>
        <div className="drawer-body">{children}</div>
        {footer ? <div className="drawer-footer">{footer}</div> : null}
      </div>
      {confirm ? (
        <div className="modal-root">
          <div className="drawer-overlay" />
          <div className="modal-panel" role="dialog" aria-modal="true" aria-labelledby={`${titleId}-confirm`}>
            <h2 id={`${titleId}-confirm`} className="heading">
              {t("common.unsavedTitle")}
            </h2>
            <p>{t("common.unsavedLead")}</p>
            <div className="row" style={{ justifyContent: "flex-end" }}>
              <button type="button" className="btn btn-secondary" onClick={() => setConfirm(false)}>
                {t("common.keepEditing")}
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  setConfirm(false);
                  onClose();
                }}
              >
                {t("common.discard")}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
