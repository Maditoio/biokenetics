"use client";

import { useMemo } from "react";
import { qrModules, qrPath } from "@/lib/qr";

export function MfaQr({ value, label }: { value: string; label: string }) {
  const drawing = useMemo(() => {
    try {
      return qrPath(qrModules(value));
    } catch {
      return null;
    }
  }, [value]);

  if (!drawing) return null;

  return (
    <svg className="mfa-qr" viewBox={`0 0 ${drawing.dim} ${drawing.dim}`} role="img" aria-label={label} shapeRendering="crispEdges">
      <rect className="mfa-qr-bg" width={drawing.dim} height={drawing.dim} />
      <path className="mfa-qr-module" d={drawing.d} />
    </svg>
  );
}

export function setupKeyFromUri(uri: string): string {
  try {
    const parsed = new URL(uri);
    return parsed.searchParams.get("secret") ?? uri;
  } catch {
    const match = uri.match(/[?&]secret=([^&]+)/i);
    return match ? decodeURIComponent(match[1]) : uri;
  }
}
