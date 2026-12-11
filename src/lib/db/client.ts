import { Pool as PgPool, type PoolClient } from "pg";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool as NeonPool } from "@neondatabase/serverless";
import * as schema from "./schema";

export type Database = NodePgDatabase<typeof schema>;
export type DbClient = PoolClient;

let appPool: PgPool | null = null;
let migratePool: PgPool | null = null;

function connectionString(url: string): string {
  // Neon accepts the Postgres protocol. Interactive transactions and SET LOCAL
  // require a session connection, which the HTTP driver cannot hold.
  if (process.env.DATABASE_DRIVER === "neon" || url.includes("neon.tech")) {
    void NeonPool;
  }
  return url;
}

export function getAppPool(): PgPool {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not configured");
  if (!appPool) appPool = new PgPool({ connectionString: connectionString(url), max: 8 });
  return appPool;
}

export function getMigratePool(): PgPool {
  const url = process.env.DATABASE_MIGRATE_URL || process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_MIGRATE_URL is not configured");
  if (!migratePool) migratePool = new PgPool({ connectionString: url, max: 2 });
  return migratePool;
}

export function dbFromClient(client: PoolClient): Database {
  return drizzle(client, { schema });
}

export { schema };
