import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { auth } from "./auth";
import { withUser, withTenant, type TenantTx } from "./db/tenant";
import {
  memberships,
  platformOperators,
  practiceSettings,
  practices,
  roleGrants,
  roles,
  user,
} from "./db/schema";
import { AppError } from "./errors";
import type { Permission } from "./permissions";
import { writeAudit } from "./audit";

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  twoFactorEnabled: boolean;
};

export type Workspace = {
  practiceId: string;
  slug: string;
  name: string;
  displayName: string;
  timezone: string;
  currency: string;
  roleId: string;
  roleKey: string;
  roleName: string;
  roleProtected: boolean;
  membershipId: string;
  grants: Set<string>;
  user: SessionUser;
};

export type MembershipView = {
  practiceId: string;
  slug: string;
  name: string;
  status: string;
  roleKey: string;
};

export async function getSessionUser(): Promise<SessionUser | null> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) return null;
  return {
    id: session.user.id,
    name: session.user.name,
    email: session.user.email,
    twoFactorEnabled: Boolean((session.user as { twoFactorEnabled?: boolean }).twoFactorEnabled),
  };
}

export async function requireUser(): Promise<SessionUser> {
  const current = await getSessionUser();
  if (!current) redirect("/sign-in");
  return current;
}

export async function isOperator(userId: string): Promise<boolean> {
  return withUser(userId, async ({ db }) => {
    const rows = await db.select().from(platformOperators).where(eq(platformOperators.userId, userId)).limit(1);
    return rows.length > 0;
  });
}

export async function listMemberships(userId: string): Promise<MembershipView[]> {
  return withUser(userId, async ({ db }) => {
    const rows = await db
      .select({
        practiceId: memberships.practiceId,
        status: memberships.status,
        slug: practices.slug,
        name: practices.name,
        roleKey: roles.key,
      })
      .from(memberships)
      .innerJoin(practices, eq(practices.id, memberships.practiceId))
      .innerJoin(roles, eq(roles.id, memberships.roleId))
      .where(eq(memberships.userId, userId));
    return rows;
  });
}

export async function requiresMfa(userId: string): Promise<boolean> {
  if (await isOperator(userId)) return true;
  const membershipRows = await listMemberships(userId);
  return membershipRows.some(
    (row) => row.status === "active" && (row.roleKey === "owner" || row.roleKey === "practice_admin"),
  );
}

export async function loadWorkspace(slug: string, current: SessionUser): Promise<Workspace | null> {
  return withUser(current.id, async ({ db }) => {
    const practiceRows = await db.select().from(practices).where(eq(practices.slug, slug)).limit(1);
    const practice = practiceRows[0];
    if (!practice) return null;
    const memberRows = await db
      .select()
      .from(memberships)
      .where(and(eq(memberships.practiceId, practice.id), eq(memberships.userId, current.id)))
      .limit(1);
    const membership = memberRows[0];
    if (!membership || membership.status !== "active") return null;
    const roleRows = await db.select().from(roles).where(eq(roles.id, membership.roleId)).limit(1);
    const role = roleRows[0];
    if (!role) return null;
    const grants = await db
      .select({ permissionKey: roleGrants.permissionKey })
      .from(roleGrants)
      .where(eq(roleGrants.roleId, role.id));
    return {
      practiceId: practice.id,
      slug: practice.slug,
      name: practice.name,
      displayName: practice.name,
      timezone: "Africa/Johannesburg",
      currency: "ZAR",
      roleId: role.id,
      roleKey: role.key,
      roleName: role.name,
      roleProtected: role.protected,
      membershipId: membership.id,
      grants: new Set(grants.map((row) => row.permissionKey)),
      user: current,
    };
  }).then(async (workspace) => {
    if (!workspace) return null;
    const settings = await withTenant({ practiceId: workspace.practiceId, userId: current.id }, async ({ db }) => {
      const rows = await db
        .select()
        .from(practiceSettings)
        .where(eq(practiceSettings.practiceId, workspace.practiceId))
        .limit(1);
      return rows[0];
    });
    if (!settings) return workspace;
    return {
      ...workspace,
      displayName: settings.displayName,
      timezone: settings.timezone,
      currency: settings.currency,
    };
  });
}

export async function requireWorkspace(slug: string): Promise<Workspace> {
  const current = await requireUser();
  if ((await requiresMfa(current.id)) && !current.twoFactorEnabled) {
    redirect("/account/security");
  }
  const workspace = await loadWorkspace(slug, current);
  if (!workspace) redirect("/workspaces");
  return workspace;
}

export function can(workspace: Workspace, permission: Permission): boolean {
  return workspace.grants.has(permission);
}

export async function withAuthorized<T>(
  slug: string,
  permission: Permission,
  fn: (workspace: Workspace, tx: TenantTx) => Promise<T>,
): Promise<T> {
  const workspace = await requireWorkspace(slug);
  if (!can(workspace, permission)) {
    await withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
      await writeAudit(db, {
        practiceId: workspace.practiceId,
        actorId: workspace.user.id,
        action: "access.denied",
        targetType: "permission",
        targetId: permission,
        outcome: "denied",
      });
    });
    throw new AppError("errors.forbidden", 403);
  }
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, (tx) => fn(workspace, tx));
}

export async function privilegedStill(userId: string): Promise<boolean> {
  const rows = await withUser(userId, async ({ db }) => {
    return db.select({ enabled: user.twoFactorEnabled }).from(user).where(eq(user.id, userId)).limit(1);
  });
  return Boolean(rows[0]?.enabled);
}
