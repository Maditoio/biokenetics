"use client";

import { useRouter } from "next/navigation";
import { useT } from "./messages";

function setCookie(name: string, value: string) {
  document.cookie = `${name}=${value}; path=/; max-age=31536000; samesite=lax`;
}

export function PreferenceControls({
  locale,
  theme,
  font,
  labelled = false,
}: {
  locale: string;
  theme: string;
  font: string;
  labelled?: boolean;
}) {
  const t = useT();
  const router = useRouter();

  function update(name: string, value: string) {
    setCookie(name, value);
    if (name === "bk_theme") {
      const resolved = value === "system" ? (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light") : value;
      document.documentElement.dataset.theme = resolved;
    }
    if (name === "bk_font") document.documentElement.dataset.font = value;
    if (name === "bk_locale") document.documentElement.lang = value;
    router.refresh();
  }

  return (
    <div className={labelled ? "prefs prefs-labelled" : "prefs"}>
      <label className={labelled ? "field" : "sr-only"} htmlFor="pref-locale">
        {t("prefs.language")}
        {labelled ? (
          <select id="pref-locale" className="select" value={locale} onChange={(event) => update("bk_locale", event.target.value)}>
            <option value="en">{t("prefs.english")}</option>
            <option value="fr">{t("prefs.french")}</option>
          </select>
        ) : null}
      </label>
      {labelled ? null : (
        <select id="pref-locale" value={locale} onChange={(event) => update("bk_locale", event.target.value)} aria-label={t("prefs.language")}>
          <option value="en">{t("prefs.english")}</option>
          <option value="fr">{t("prefs.french")}</option>
        </select>
      )}
      <label className={labelled ? "field" : "sr-only"} htmlFor="pref-theme">
        {t("prefs.theme")}
        {labelled ? (
          <select id="pref-theme" className="select" value={theme} onChange={(event) => update("bk_theme", event.target.value)}>
            <option value="light">{t("prefs.light")}</option>
            <option value="dark">{t("prefs.dark")}</option>
            <option value="system">{t("prefs.system")}</option>
          </select>
        ) : null}
      </label>
      {labelled ? null : (
        <select id="pref-theme" value={theme} onChange={(event) => update("bk_theme", event.target.value)} aria-label={t("prefs.theme")}>
          <option value="light">{t("prefs.light")}</option>
          <option value="dark">{t("prefs.dark")}</option>
          <option value="system">{t("prefs.system")}</option>
        </select>
      )}
      <label className={labelled ? "field" : "sr-only"} htmlFor="pref-font">
        {t("prefs.textSize")}
        {labelled ? (
          <select id="pref-font" className="select" value={font} onChange={(event) => update("bk_font", event.target.value)}>
            <option value="compact">{t("prefs.compact")}</option>
            <option value="default">{t("prefs.default")}</option>
            <option value="comfortable">{t("prefs.comfortable")}</option>
            <option value="large">{t("prefs.large")}</option>
          </select>
        ) : null}
      </label>
      {labelled ? null : (
        <select id="pref-font" value={font} onChange={(event) => update("bk_font", event.target.value)} aria-label={t("prefs.textSize")}>
          <option value="compact">{t("prefs.compact")}</option>
          <option value="default">{t("prefs.default")}</option>
          <option value="comfortable">{t("prefs.comfortable")}</option>
          <option value="large">{t("prefs.large")}</option>
        </select>
      )}
    </div>
  );
}
