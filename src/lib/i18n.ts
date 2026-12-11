import en from "../../messages/en.json";
import fr from "../../messages/fr.json";

export type Locale = "en" | "fr";
export type Messages = typeof en;

const catalogs: Record<Locale, Messages> = { en, fr: fr as Messages };

export function isLocale(value: string | undefined): value is Locale {
  return value === "en" || value === "fr";
}

export function getMessages(locale: Locale): Messages {
  return catalogs[locale] ?? catalogs.en;
}

export function translate(
  messages: Messages,
  key: string,
  vars?: Record<string, string | number>,
): string {
  const parts = key.split(".");
  let value: unknown = messages;
  for (let index = 0; index < parts.length; index += 1) {
    if (!value || typeof value !== "object") {
      value = undefined;
      break;
    }
    const record = value as Record<string, unknown>;
    const rest = parts.slice(index).join(".");
    if (rest in record) {
      value = record[rest];
      break;
    }
    if (!(parts[index] in record)) {
      value = undefined;
      break;
    }
    value = record[parts[index]];
  }
  if (typeof value !== "string") return key;
  return value.replace(/\{(\w+)\}/g, (_, name: string) => String(vars?.[name] ?? ""));
}

export function statusLabel(messages: Messages, status: string): string {
  const key = `status.${status}`;
  const label = translate(messages, key);
  return label === key ? status : label;
}

export function roleLabel(messages: Messages, key: string, fallback: string): string {
  const label = translate(messages, `rolesSeed.${key}`);
  return label === `rolesSeed.${key}` ? fallback : label;
}
