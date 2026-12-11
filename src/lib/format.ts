import type { Locale } from "./i18n";

export function formatMoney(cents: number, currency: string, locale: Locale): string {
  return new Intl.NumberFormat(locale === "fr" ? "fr-ZA" : "en-ZA", {
    style: "currency",
    currency,
  }).format(cents / 100);
}

export function formatDate(value: string | Date, locale: Locale, timeZone: string): string {
  const date = typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00Z`) : new Date(value);
  return new Intl.DateTimeFormat(locale === "fr" ? "fr-ZA" : "en-ZA", {
    dateStyle: "medium",
    timeZone: typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? "UTC" : timeZone,
  }).format(date);
}

export function formatDateTime(value: string | Date, locale: Locale, timeZone: string): string {
  return new Intl.DateTimeFormat(locale === "fr" ? "fr-ZA" : "en-ZA", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone,
  }).format(new Date(value));
}

export function weekdayName(date: string, locale: Locale): string {
  return new Intl.DateTimeFormat(locale === "fr" ? "fr-ZA" : "en-ZA", {
    weekday: "long",
    timeZone: "UTC",
  }).format(new Date(`${date}T00:00:00Z`));
}

export function todayInZone(timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

export function parseMoneyToCents(input: string): number | null {
  const normalized = input.replace(/[Rr\s]/g, "").replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null;
  const [whole, fraction = ""] = normalized.split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return parts.slice(0, 2).map((part) => part[0]?.toUpperCase() ?? "").join("") || "?";
}

export function avatarIndex(id: string): number {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) hash = (hash + id.charCodeAt(i) * (i + 1)) % 5;
  return hash;
}
