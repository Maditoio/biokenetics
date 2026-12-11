"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { useT } from "./messages";
import type { ActionResult } from "@/lib/errors";

export function useActionNotice() {
  const router = useRouter();
  const [notice, setNotice] = useState<{ tone: "ok" | "error"; key: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function run(task: () => Promise<ActionResult>) {
    if (busy) return;
    setBusy(true);
    try {
      const result = await task();
      if (!result.ok) {
        setNotice({ tone: "error", key: result.error });
        return;
      }
      setNotice({ tone: "ok", key: result.message ?? "common.saved" });
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return { notice, busy, run };
}

export function ActionNotice({ notice }: { notice: { tone: "ok" | "error"; key: string } | null }) {
  const t = useT();
  if (!notice) return null;
  return (
    <p className={notice.tone === "ok" ? "banner banner-success" : "banner banner-danger"} role="status">
      {t(notice.key)}
    </p>
  );
}
