"use client";

import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";
import { useT } from "./messages";

export function SignOutButton({ className = "btn btn-secondary" }: { className?: string }) {
  const t = useT();
  const router = useRouter();
  return (
    <button
      type="button"
      className={className}
      onClick={async () => {
        await authClient.signOut();
        router.push("/sign-in");
        router.refresh();
      }}
    >
      {t("auth.signOut")}
    </button>
  );
}
