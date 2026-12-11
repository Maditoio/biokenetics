import { and, desc, eq } from "drizzle-orm";
import { withTenant, withUser } from "../db/tenant";
import {
  auditEvents,
  invitations,
  memberships,
  practiceSettings,
  practices,
  roleGrants,
  roles,
  user,
} from "../db/schema";
import { can, type Workspace } from "../access";
import { AppError } from "../errors";
import { writeAudit } from "../audit";
import { hashToken, newToken } from "../crypto";
import { missingDependencies, PERMISSIONS, STARTER_ROLES, type Permission } from "../permissions";
import { sendMail } from "../mail";
import { publicOrigin } from "../origin";

function assertGrant(workspace: Workspace, permission: Permission) {
  if (!can(workspace, permission)) throw new AppError("errors.forbidden", 403);
}

export async function listMembers(workspace: Workspace) {
  assertGrant(workspace, "admin.members.read");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const rows = await db
      .select({
        id: memberships.id,
        userId: memberships.userId,
        status: memberships.status,
        roleId: memberships.roleId,
        roleKey: roles.key,
        roleName: roles.name,
        name: user.name,
        email: user.email,
      })
      .from(memberships)
      .innerJoin(roles, eq(roles.id, memberships.roleId))
      .innerJoin(user, eq(user.id, memberships.userId))
      .where(eq(memberships.practiceId, workspace.practiceId));
    const grants = await db.select().from(roleGrants).where(eq(roleGrants.practiceId, workspace.practiceId));
    return rows.map((row) => ({
      ...row,
      grants: grants.filter((grant) => grant.roleId === row.roleId).map((grant) => grant.permissionKey),
    }));
  });
}

export async function listInvitations(workspace: Workspace) {
  assertGrant(workspace, "admin.members.read");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    return db
      .select()
      .from(invitations)
      .where(eq(invitations.practiceId, workspace.practiceId))
      .orderBy(desc(invitations.createdAt));
  });
}

export async function listRoles(workspace: Workspace) {
  if (!can(workspace, "admin.roles.manage") && !can(workspace, "admin.invite") && !can(workspace, "admin.assign_role")) {
    throw new AppError("errors.forbidden", 403);
  }
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const roleRows = await db.select().from(roles).where(eq(roles.practiceId, workspace.practiceId));
    const grants = await db.select().from(roleGrants).where(eq(roleGrants.practiceId, workspace.practiceId));
    return roleRows.map((role) => ({
      ...role,
      grants: grants.filter((grant) => grant.roleId === role.id).map((grant) => grant.permissionKey),
    }));
  });
}

async function roleGrantSet(workspace: Workspace, roleId: string) {
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const grants = await db.select().from(roleGrants).where(eq(roleGrants.roleId, roleId));
    return new Set(grants.map((grant) => grant.permissionKey));
  });
}

function withinAuthority(workspace: Workspace, grants: Iterable<string>) {
  for (const grant of grants) {
    if (!workspace.grants.has(grant)) return false;
  }
  return true;
}

export async function inviteMember(workspace: Workspace, email: string, roleId: string) {
  assertGrant(workspace, "admin.invite");
  const normalized = email.trim().toLowerCase();
  if (!normalized.includes("@")) throw new AppError("common.validation");
  const targetGrants = await roleGrantSet(workspace, roleId);
  if (!withinAuthority(workspace, targetGrants)) throw new AppError("members.escalation", 403);
  const role = (await listRoles(workspace)).find((item) => item.id === roleId);
  if (!role) throw new AppError("errors.notFound", 404);
  if (role.protected && workspace.roleKey !== "owner") throw new AppError("members.escalation", 403);
  const token = newToken();
  await withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    await db.insert(invitations).values({
      practiceId: workspace.practiceId,
      email: normalized,
      roleId,
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 72),
      invitedBy: workspace.user.id,
    });
    await writeAudit(db, {
      practiceId: workspace.practiceId,
      actorId: workspace.user.id,
      action: "member.invite",
      targetType: "invitation",
      outcome: "success",
    });
  });
  const link = `${await publicOrigin()}/invite/${token}`;
  const emailed = await sendMail(normalized, "Practice invitation", link);
  return { link, emailed };
}

export async function revokeInvitation(workspace: Workspace, invitationId: string) {
  assertGrant(workspace, "admin.invite");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const updated = await db
      .update(invitations)
      .set({ revokedAt: new Date() })
      .where(and(eq(invitations.practiceId, workspace.practiceId), eq(invitations.id, invitationId)))
      .returning();
    if (!updated[0]) throw new AppError("errors.notFound", 404);
    await writeAudit(db, {
      practiceId: workspace.practiceId,
      actorId: workspace.user.id,
      action: "member.revoke",
      targetType: "invitation",
      targetId: invitationId,
      outcome: "success",
    });
  });
}

async function ownerCount(workspace: Workspace) {
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const rows = await db
      .select({ id: memberships.id, status: memberships.status, key: roles.key })
      .from(memberships)
      .innerJoin(roles, eq(roles.id, memberships.roleId))
      .where(eq(memberships.practiceId, workspace.practiceId));
    return rows.filter((row) => row.key === "owner" && row.status === "active").length;
  });
}

export async function assignRole(workspace: Workspace, membershipId: string, roleId: string, reason: string) {
  assertGrant(workspace, "admin.assign_role");
  if (!reason.trim()) throw new AppError("common.required");
  const members = await listMembers(workspace);
  const target = members.find((member) => member.id === membershipId);
  if (!target) throw new AppError("errors.notFound", 404);
  const currentGrants = await roleGrantSet(workspace, target.roleId);
  const nextGrants = await roleGrantSet(workspace, roleId);
  if (!withinAuthority(workspace, currentGrants) || !withinAuthority(workspace, nextGrants)) {
    throw new AppError("members.escalation", 403);
  }
  if (target.userId === workspace.user.id && [...nextGrants].some((grant) => !workspace.grants.has(grant))) {
    throw new AppError("members.selfEscalation", 403);
  }
  const nextRole = (await listRoles(workspace)).find((role) => role.id === roleId);
  if (!nextRole) throw new AppError("errors.notFound", 404);
  if ((target.roleKey === "owner" || nextRole.protected) && workspace.roleKey !== "owner") {
    throw new AppError("members.escalation", 403);
  }
  if (target.roleKey === "owner" && nextRole.key !== "owner" && (await ownerCount(workspace)) <= 1) {
    throw new AppError("members.lastOwner", 409);
  }
  await withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    await db.update(memberships).set({ roleId }).where(and(eq(memberships.id, membershipId), eq(memberships.practiceId, workspace.practiceId)));
    await writeAudit(db, {
      practiceId: workspace.practiceId,
      actorId: workspace.user.id,
      action: "member.assign",
      targetType: "membership",
      targetId: membershipId,
      outcome: "success",
      reason: reason.trim(),
    });
  });
}

export async function setMembershipStatus(workspace: Workspace, membershipId: string, status: "active" | "suspended", reason: string) {
  assertGrant(workspace, "admin.suspend");
  if (!reason.trim()) throw new AppError("common.required");
  const members = await listMembers(workspace);
  const target = members.find((member) => member.id === membershipId);
  if (!target) throw new AppError("errors.notFound", 404);
  const currentGrants = await roleGrantSet(workspace, target.roleId);
  if (!withinAuthority(workspace, currentGrants)) throw new AppError("members.escalation", 403);
  if (status === "suspended" && target.roleKey === "owner" && (await ownerCount(workspace)) <= 1) {
    throw new AppError("members.lastOwner", 409);
  }
  await withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    await db.update(memberships).set({ status }).where(and(eq(memberships.id, membershipId), eq(memberships.practiceId, workspace.practiceId)));
    await writeAudit(db, {
      practiceId: workspace.practiceId,
      actorId: workspace.user.id,
      action: status === "suspended" ? "member.suspend" : "member.restore",
      targetType: "membership",
      targetId: membershipId,
      outcome: "success",
      reason: reason.trim(),
    });
  });
}

export async function transferOwnership(workspace: Workspace, membershipId: string, reason: string) {
  if (workspace.roleKey !== "owner") throw new AppError("errors.forbidden", 403);
  if (!reason.trim()) throw new AppError("common.required");
  const roleRows = await listRoles(workspace);
  const ownerRole = roleRows.find((role) => role.key === "owner");
  const adminRole = roleRows.find((role) => role.key === "practice_admin") ?? roleRows.find((role) => role.key === "clinician");
  if (!ownerRole || !adminRole) throw new AppError("errors.notFound", 404);
  await withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const target = await db
      .select()
      .from(memberships)
      .where(and(eq(memberships.id, membershipId), eq(memberships.practiceId, workspace.practiceId), eq(memberships.status, "active")))
      .limit(1);
    if (!target[0]) throw new AppError("errors.notFound", 404);
    await db.update(memberships).set({ roleId: ownerRole.id }).where(eq(memberships.id, membershipId));
    await db.update(memberships).set({ roleId: adminRole.id }).where(eq(memberships.id, workspace.membershipId));
    await writeAudit(db, {
      practiceId: workspace.practiceId,
      actorId: workspace.user.id,
      action: "member.transfer",
      targetType: "membership",
      targetId: membershipId,
      outcome: "success",
      reason: reason.trim(),
    });
  });
}

export async function saveRoleGrants(workspace: Workspace, roleId: string, grants: string[]) {
  assertGrant(workspace, "admin.roles.manage");
  const role = (await listRoles(workspace)).find((item) => item.id === roleId);
  if (!role) throw new AppError("errors.notFound", 404);
  if (role.protected) throw new AppError("roles.ownerLocked", 403);
  const unique = [...new Set(grants)].filter((grant) => (PERMISSIONS as readonly string[]).includes(grant));
  if (missingDependencies(unique).length) throw new AppError("roles.dependency");
  if (!withinAuthority(workspace, unique) || !withinAuthority(workspace, role.grants)) {
    throw new AppError("members.escalation", 403);
  }
  await withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    await db.delete(roleGrants).where(and(eq(roleGrants.roleId, roleId), eq(roleGrants.practiceId, workspace.practiceId)));
    if (unique.length) {
      await db.insert(roleGrants).values(
        unique.map((permissionKey) => ({
          practiceId: workspace.practiceId,
          roleId,
          permissionKey,
        })),
      );
    }
    await writeAudit(db, {
      practiceId: workspace.practiceId,
      actorId: workspace.user.id,
      action: "role.update",
      targetType: "role",
      targetId: roleId,
      outcome: "success",
    });
  });
}

export async function createRole(workspace: Workspace, name: string, sourceRoleId?: string) {
  assertGrant(workspace, "admin.roles.manage");
  if (!name.trim()) throw new AppError("common.required");
  const source = sourceRoleId ? (await listRoles(workspace)).find((role) => role.id === sourceRoleId) : null;
  const grants = source ? source.grants.filter((grant) => workspace.grants.has(grant)) : [];
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const key = `custom_${Date.now()}`;
    const inserted = await db
      .insert(roles)
      .values({
        practiceId: workspace.practiceId,
        key,
        name: name.trim(),
        protected: false,
      })
      .returning();
    if (grants.length) {
      await db.insert(roleGrants).values(
        grants.map((permissionKey) => ({
          practiceId: workspace.practiceId,
          roleId: inserted[0].id,
          permissionKey,
        })),
      );
    }
    await writeAudit(db, {
      practiceId: workspace.practiceId,
      actorId: workspace.user.id,
      action: "role.create",
      targetType: "role",
      targetId: inserted[0].id,
      outcome: "success",
    });
    return inserted[0];
  });
}

export async function getSettings(workspace: Workspace) {
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    const rows = await db.select().from(practiceSettings).where(eq(practiceSettings.practiceId, workspace.practiceId)).limit(1);
    return rows[0];
  });
}

export async function updateSettings(
  workspace: Workspace,
  input: {
    displayName: string;
    timezone: string;
    currency: string;
    invoicePrefix: string;
    fileSizeLimit: number;
    address: string;
    phone: string;
    email: string;
    invoiceFooter: string;
  },
) {
  assertGrant(workspace, "admin.settings.edit");
  if (!input.displayName.trim()) throw new AppError("common.required");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    await db
      .update(practiceSettings)
      .set({
        displayName: input.displayName.trim(),
        timezone: input.timezone || "Africa/Johannesburg",
        currency: input.currency || "ZAR",
        invoicePrefix: input.invoicePrefix || "INV",
        fileSizeLimit: input.fileSizeLimit || 5_000_000,
        address: input.address,
        phone: input.phone,
        email: input.email,
        invoiceFooter: input.invoiceFooter,
        updatedAt: new Date(),
      })
      .where(eq(practiceSettings.practiceId, workspace.practiceId));
    await db.update(practices).set({ name: input.displayName.trim() }).where(eq(practices.id, workspace.practiceId));
    await writeAudit(db, {
      practiceId: workspace.practiceId,
      actorId: workspace.user.id,
      action: "settings.update",
      targetType: "practice_settings",
      targetId: workspace.practiceId,
      outcome: "success",
    });
  });
}

export async function listAudit(workspace: Workspace) {
  assertGrant(workspace, "admin.audit.read");
  return withTenant({ practiceId: workspace.practiceId, userId: workspace.user.id }, async ({ db }) => {
    return db
      .select()
      .from(auditEvents)
      .where(eq(auditEvents.practiceId, workspace.practiceId))
      .orderBy(desc(auditEvents.createdAt))
      .limit(200);
  });
}

export async function effectivePermissions(workspace: Workspace, membershipId: string) {
  assertGrant(workspace, "admin.members.read");
  const members = await listMembers(workspace);
  const member = members.find((item) => item.id === membershipId);
  if (!member) throw new AppError("errors.notFound", 404);
  return [...(await roleGrantSet(workspace, member.roleId))];
}

export async function provisionPractice(operatorId: string, input: { slug: string; name: string; ownerEmail: string }) {
  const slug = input.slug.trim().toLowerCase();
  if (!/^[a-z0-9-]{2,40}$/.test(slug) || !input.name.trim() || !input.ownerEmail.includes("@")) {
    throw new AppError("common.validation");
  }
  return withUser(operatorId, async ({ db }) => {
    const existing = await db.select().from(practices).where(eq(practices.slug, slug)).limit(1);
    if (existing[0]) throw new AppError("operator.slugTaken");
    const created = await db.insert(practices).values({ slug, name: input.name.trim() }).returning();
    const practiceId = created[0].id;
    await db.insert(practiceSettings).values({
      practiceId,
      displayName: input.name.trim(),
    });
    let ownerRoleId = "";
    for (const starter of STARTER_ROLES) {
      const role = await db
        .insert(roles)
        .values({
          practiceId,
          key: starter.key,
          name: starter.key,
          protected: starter.protected,
        })
        .returning();
      if (starter.key === "owner") ownerRoleId = role[0].id;
      await db.insert(roleGrants).values(
        starter.grants.map((permissionKey) => ({
          practiceId,
          roleId: role[0].id,
          permissionKey,
        })),
      );
    }
    const token = newToken();
    await db.insert(invitations).values({
      practiceId,
      email: input.ownerEmail.trim().toLowerCase(),
      roleId: ownerRoleId,
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 72),
      invitedBy: operatorId,
    });
    await writeAudit(db, {
      practiceId,
      actorId: operatorId,
      action: "practice.create",
      targetType: "practice",
      targetId: practiceId,
      outcome: "success",
    });
    const link = `${await publicOrigin()}/invite/${token}`;
    const emailed = await sendMail(input.ownerEmail.trim().toLowerCase(), "Practice invitation", link);
    return { practiceId, link, emailed };
  });
}

export async function listPracticesForOperator(operatorId: string) {
  return withUser(operatorId, async ({ db }) => {
    return db.select({ id: practices.id, slug: practices.slug, name: practices.name, createdAt: practices.createdAt }).from(practices);
  });
}

export async function lookupInvitation(token: string) {
  return withRuntimeQuery(async (client) => {
    const result = await client.query("SELECT * FROM lookup_invitation($1)", [hashToken(token)]);
    return result.rows[0] as
      | {
          id: string;
          practice_id: string;
          email: string;
          role_id: string;
          expires_at: Date;
          revoked_at: Date | null;
          accepted_at: Date | null;
        }
      | undefined;
  });
}

async function withRuntimeQuery<T>(fn: (client: import("pg").PoolClient) => Promise<T>): Promise<T> {
  const { getAppPool } = await import("../db/client");
  const client = await getAppPool().connect();
  try {
    return await fn(client);
  } finally {
    client.release();
  }
}

export async function completeInvitation(token: string, userId: string, email: string) {
  try {
    return await withRuntimeQuery(async (client) => {
      const result = await client.query("SELECT accept_invitation($1, $2, $3) AS practice_id", [
        hashToken(token),
        userId,
        email,
      ]);
      return result.rows[0]?.practice_id as string;
    });
  } catch {
    throw new AppError("auth.inviteInvalid");
  }
}
