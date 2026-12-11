import { headers } from "next/headers";

function localOrigin(value: string | null) {
  if (!value) return null;
  try {
    const url = new URL(value.includes("://") ? value : `http://${value}`);
    if (url.hostname === "localhost" || url.hostname === "127.0.0.1") return url.origin;
  } catch {
    return null;
  }
  return null;
}

function isLocalHostname(hostname: string) {
  return hostname === "localhost" || hostname === "127.0.0.1";
}

export async function publicOrigin() {
  const configured = (process.env.APP_BASE_URL || "http://localhost:3000").replace(/\/$/, "");
  if (process.env.APP_ENV === "production") return configured;
  try {
    const configuredUrl = new URL(configured);
    if (!isLocalHostname(configuredUrl.hostname)) return configured;
  } catch {
    return configured;
  }
  const requestHeaders = await headers();
  const fromOrigin = localOrigin(requestHeaders.get("origin"));
  if (fromOrigin) return fromOrigin;
  const host = requestHeaders.get("x-forwarded-host") || requestHeaders.get("host");
  const proto = requestHeaders.get("x-forwarded-proto") || "http";
  const fromHost = localOrigin(host ? `${proto}://${host}` : null);
  return fromHost || configured;
}
