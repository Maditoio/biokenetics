import { and, eq, ilike, or } from "drizzle-orm";
import { can, isOperator, type Workspace } from "../access";
import { writeAudit } from "../audit";
import { memberships, roles, session, twoFactor, user } from "../db/schema";
import { withTenant, withUser, type TenantTx } from "../db/tenant";
import { AppError } from "../errors";

export type OperatorUserMatch = {
  id: string;
  name: string;
  email: string;
  twoFactorEnabled: boolean;
};

function managesMembers(workspace: Workspace): boolean {
  return can(workspace, "admin.invite") || can(workspace, "admin.assign_role") || can(workspace, "admin.suspend");
}

function canResetPracticeAuthenticator(workspace: Workspace): boolean {
  if (workspace.roleKey === "owner") return true;
  return workspace.roleKey === "practice_admin" && managesMembers(workspace);
}

async function clearAuthenticatorEnrollment(tx: TenantTx, targetUserId: string) {
  await tx.db.delete(twoFactor).where(eq(twoFactor.userId, targetUserId));
  await tx.db
    .update(user)
    .set({ twoFactorEnabled: false, updatedAt: new Date() })
    .where(eq(user.id, targetUserId));
  await tx.db.delete(session).where(eq(session.userId, targetUserId));
}

async function auditPracticeReset(
  workspace: Workspace,
  targetUserId: string | null,
  outcome: "success" | "denied",
  reason?: string,
) {
  await withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    await writeAudit(db, {
      practiceId: workspace.practiceId,
      actorId: workspace.user.id,
      action: "member.reset_authenticator",
      targetType: "user",
      targetId: targetUserId,
      outcome,
      reason: reason ?? null,
    });
  });
}

async function auditOperatorReset(
  operatorId: string,
  targetUserId: string | null,
  outcome: "success" | "denied",
  reason?: string,
) {
  await withUser(operatorId, async ({ db }) => {
    await writeAudit(db, {
      practiceId: null,
      actorId: operatorId,
      action: "operator.reset_authenticator",
      targetType: "user",
      targetId: targetUserId,
      outcome,
      reason: reason ?? null,
    });
  });
}

export async function resetMemberAuthenticator(workspace: Workspace, membershipId: string) {
  if (!canResetPracticeAuthenticator(workspace)) {
    await auditPracticeReset(workspace, membershipId || null, "denied", "forbidden");
    throw new AppError("errors.forbidden", 403);
  }
  if (!membershipId) throw new AppError("errors.notFound", 404);

  const target = await withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const actorRows = await db
      .select({
        status: memberships.status,
        roleKey: roles.key,
      })
      .from(memberships)
      .innerJoin(roles, eq(roles.id, memberships.roleId))
      .where(and(eq(memberships.practiceId, workspace.practiceId), eq(memberships.userId, workspace.user.id)))
      .limit(1);
    const actor = actorRows[0];
    if (!actor || actor.status !== "active") return { kind: "forbidden" as const, userId: membershipId };

    const actorIsOwner = actor.roleKey === "owner";
    const actorIsAdmin = actor.roleKey === "practice_admin" && managesMembers(workspace);
    if (!actorIsOwner && !actorIsAdmin) return { kind: "forbidden" as const, userId: membershipId };

    const rows = await db
      .select({
        id: memberships.id,
        userId: memberships.userId,
        status: memberships.status,
        roleKey: roles.key,
      })
      .from(memberships)
      .innerJoin(roles, eq(roles.id, memberships.roleId))
      .where(and(eq(memberships.id, membershipId), eq(memberships.practiceId, workspace.practiceId)))
      .limit(1);
    const member = rows[0];
    if (!member) return { kind: "missing" as const };
    if (member.userId === workspace.user.id) return { kind: "self" as const, userId: member.userId };
    if (!actorIsOwner && member.roleKey === "owner") return { kind: "forbidden" as const, userId: member.userId };
    return { kind: "ok" as const, userId: member.userId };
  });

  if (target.kind === "missing") {
    await auditPracticeReset(workspace, membershipId, "denied", "not_found");
    throw new AppError("errors.notFound", 404);
  }
  if (target.kind === "self") {
    await auditPracticeReset(workspace, target.userId, "denied", "self");
    throw new AppError("members.resetAuthenticatorSelf", 403);
  }
  if (target.kind === "forbidden") {
    await auditPracticeReset(workspace, target.userId ?? membershipId, "denied", "forbidden");
    throw new AppError("errors.forbidden", 403);
  }

  const exists = await withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const rows = await db.select({ id: user.id }).from(user).where(eq(user.id, target.userId)).limit(1);
    return Boolean(rows[0]);
  });
  if (!exists) {
    await auditPracticeReset(workspace, target.userId, "denied", "not_found");
    throw new AppError("errors.notFound", 404);
  }

  try {
    await withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async (tx) => {
      await clearAuthenticatorEnrollment(tx, target.userId);
      await writeAudit(tx.db, {
        practiceId: workspace.practiceId,
        actorId: workspace.user.id,
        action: "member.reset_authenticator",
        targetType: "user",
        targetId: target.userId,
        outcome: "success",
      });
    });
  } catch (error) {
    await auditPracticeReset(workspace, target.userId, "denied", "failed");
    throw error;
  }
}

function likePattern(value: string) {
  return `%${value.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_")}%`;
}

export async function searchUsersForOperator(operatorId: string, query: string): Promise<OperatorUserMatch[]> {
  if (!(await isOperator(operatorId))) {
    throw new AppError("errors.forbidden", 403);
  }
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];
  const pattern = likePattern(trimmed);
  return withUser(operatorId, async ({ db }) => {
    const rows = await db
      .select({
        id: user.id,
        name: user.name,
        email: user.email,
        twoFactorEnabled: user.twoFactorEnabled,
      })
      .from(user)
      .where(or(ilike(user.name, pattern), ilike(user.email, pattern)))
      .limit(20);
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      email: row.email,
      twoFactorEnabled: Boolean(row.twoFactorEnabled),
    }));
  });
}

export async function resetUserAuthenticatorAsOperator(operatorId: string, targetUserId: string) {
  if (!(await isOperator(operatorId))) {
    throw new AppError("errors.forbidden", 403);
  }
  if (!targetUserId) throw new AppError("errors.notFound", 404);
  if (targetUserId === operatorId) {
    await auditOperatorReset(operatorId, targetUserId, "denied", "self");
    throw new AppError("operator.resetAuthenticatorSelf", 403);
  }

  const exists = await withUser(operatorId, async ({ db }) => {
    const rows = await db.select({ id: user.id }).from(user).where(eq(user.id, targetUserId)).limit(1);
    return Boolean(rows[0]);
  });
  if (!exists) {
    await auditOperatorReset(operatorId, targetUserId, "denied", "not_found");
    throw new AppError("errors.notFound", 404);
  }

  try {
    await withUser(operatorId, async (tx) => {
      await clearAuthenticatorEnrollment(tx, targetUserId);
      await writeAudit(tx.db, {
        practiceId: null,
        actorId: operatorId,
        action: "operator.reset_authenticator",
        targetType: "user",
        targetId: targetUserId,
        outcome: "success",
      });
    });
  } catch (error) {
    await auditOperatorReset(operatorId, targetUserId, "denied", "failed");
    throw error;
  }
}

export function practiceCanResetAuthenticator(workspace: Workspace): boolean {
  return canResetPracticeAuthenticator(workspace);
}
