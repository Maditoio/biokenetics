import { cookies } from "next/headers";
import { isLocale, type Locale } from "./i18n";

export type ThemePreference = "light" | "dark" | "system";
export type FontPreference = "compact" | "default" | "comfortable" | "large";

export type Preferences = {
  locale: Locale;
  theme: ThemePreference;
  font: FontPreference;
};

export async function readPreferences(): Promise<Preferences> {
  const store = await cookies();
  const localeValue = store.get("bk_locale")?.value;
  const themeValue = store.get("bk_theme")?.value;
  const fontValue = store.get("bk_font")?.value;
  const locale = isLocale(localeValue) ? localeValue : "en";
  const theme: ThemePreference =
    themeValue === "light" || themeValue === "dark" || themeValue === "system" ? themeValue : "system";
  const font: FontPreference =
    fontValue === "compact" || fontValue === "comfortable" || fontValue === "large" || fontValue === "default"
      ? fontValue
      : "default";
  return { locale, theme, font };
}
