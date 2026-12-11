import { randomUUID } from "crypto";
import { hashPassword } from "better-auth/crypto";
import { getAppPool } from "./db/client";

export async function findUserByEmail(email: string) {
  const result = await getAppPool().query(`SELECT id, email, name FROM "user" WHERE lower(email) = lower($1) LIMIT 1`, [email]);
  return result.rows[0] as { id: string; email: string; name: string } | undefined;
}

export async function createCredentialUser(input: { name: string; email: string; password: string }) {
  const id = randomUUID();
  const now = new Date();
  const password = await hashPassword(input.password);
  const pool = getAppPool();
  await pool.query(
    `INSERT INTO "user" (id, name, email, "emailVerified", "createdAt", "updatedAt", "twoFactorEnabled")
     VALUES ($1, $2, $3, true, $4, $4, false)`,
    [id, input.name, input.email.toLowerCase(), now],
  );
  await pool.query(
    `INSERT INTO "account" (id, "accountId", "providerId", "userId", password, "createdAt", "updatedAt")
     VALUES ($1, $2, 'credential', $2, $3, $4, $4)`,
    [randomUUID(), id, password, now],
  );
  return id;
}
