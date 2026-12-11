import type { PoolClient } from "pg";
import { dbFromClient, getAppPool, type Database } from "./client";

export type TenantTx = {
  db: Database;
  client: PoolClient;
};

async function runTransaction<T>(setup: (client: PoolClient) => Promise<void>, fn: (tx: TenantTx) => Promise<T>): Promise<T> {
  const client = await getAppPool().connect();
  try {
    await client.query("BEGIN");
    await setup(client);
    const result = await fn({ db: dbFromClient(client), client });
    await client.query("COMMIT");
    return result;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // The connection is released below even if rollback fails.
    }
    throw error;
  } finally {
    client.release();
  }
}

export async function withUser<T>(userId: string, fn: (tx: TenantTx) => Promise<T>): Promise<T> {
  return runTransaction(async (client) => {
    await client.query("SELECT set_config('app.user_id', $1, true)", [userId]);
    await client.query("SELECT set_config('app.practice_id', '', true)");
  }, fn);
}

export async function withTenant<T>(
  context: { practiceId: string; userId: string },
  fn: (tx: TenantTx) => Promise<T>,
): Promise<T> {
  if (!context.practiceId || !context.userId) {
    throw new Error("Tenant context is required");
  }
  return runTransaction(async (client) => {
    await client.query("SELECT set_config('app.user_id', $1, true)", [context.userId]);
    await client.query("SELECT set_config('app.practice_id', $1, true)", [context.practiceId]);
  }, fn);
}

export async function withRuntime<T>(fn: (tx: TenantTx) => Promise<T>): Promise<T> {
  return runTransaction(async () => undefined, fn);
}
