import { auditEvents } from "./db/schema";
import type { Database } from "./db/client";

export async function writeAudit(
  db: Database,
  event: {
    practiceId?: string | null;
    actorId?: string | null;
    action: string;
    targetType: string;
    targetId?: string | null;
    outcome: "success" | "denied";
    reason?: string | null;
  },
) {
  await db.insert(auditEvents).values({
    practiceId: event.practiceId ?? null,
    actorId: event.actorId ?? null,
    action: event.action,
    targetType: event.targetType,
    targetId: event.targetId ?? null,
    outcome: event.outcome,
    reason: event.reason ?? null,
  });
}
