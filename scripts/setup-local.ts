import { randomBytes } from "crypto";
import { writeFileSync, existsSync, readFileSync } from "fs";
import { Pool } from "pg";

const ownerPassword = process.env.LOCAL_OWNER_PASSWORD || "biokinetics_owner_local";
const appPassword = process.env.LOCAL_APP_PASSWORD || "biokinetics_app_local";

async function main() {
  const admin = new Pool({ connectionString: process.env.LOCAL_ADMIN_URL || "postgresql:///postgres" });
  const client = await admin.connect();
  try {
    await client.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'biokinetics_owner') THEN
          CREATE ROLE biokinetics_owner LOGIN PASSWORD '${ownerPassword}' NOSUPERUSER CREATEDB;
        END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'biokinetics_app') THEN
          CREATE ROLE biokinetics_app LOGIN PASSWORD '${appPassword}' NOSUPERUSER NOBYPASSRLS NOCREATEDB NOCREATEROLE;
        END IF;
      END $$;
    `);
    const existing = await client.query("SELECT 1 FROM pg_database WHERE datname = 'biokinetics'");
    if (existing.rowCount === 0) {
      await client.query("CREATE DATABASE biokinetics OWNER biokinetics_owner");
    }
    await client.query("GRANT CONNECT ON DATABASE biokinetics TO biokinetics_app");
    await client.query("GRANT CONNECT ON DATABASE biokinetics TO biokinetics_owner");
  } finally {
    client.release();
    await admin.end();
  }

  const owner = new Pool({
    connectionString: `postgresql://biokinetics_owner:${ownerPassword}@127.0.0.1:5432/biokinetics`,
  });
  await owner.query("GRANT USAGE, CREATE ON SCHEMA public TO biokinetics_owner");
  await owner.query("GRANT USAGE ON SCHEMA public TO biokinetics_app");
  await owner.end();

  if (!existsSync(".env.local")) {
    const secret = randomBytes(32).toString("base64");
    const enc = randomBytes(32).toString("base64");
    const lookup = randomBytes(32).toString("base64");
    writeFileSync(
      ".env.local",
      [
        "APP_ENV=development",
        "BETTER_AUTH_SECRET=" + secret,
        "BETTER_AUTH_URL=http://localhost:3000",
        "ID_ENCRYPTION_KEY=" + enc,
        "ID_LOOKUP_KEY=" + lookup,
        `DATABASE_MIGRATE_URL=postgresql://biokinetics_owner:${ownerPassword}@127.0.0.1:5432/biokinetics`,
        `DATABASE_URL=postgresql://biokinetics_app:${appPassword}@127.0.0.1:5432/biokinetics`,
        "APP_BASE_URL=http://localhost:3000",
        "",
      ].join("\n"),
    );
  } else {
    const current = readFileSync(".env.local", "utf8");
    if (!current.includes("DATABASE_URL=")) {
      throw new Error(".env.local exists but does not contain DATABASE_URL");
    }
  }
  console.log("Local database roles are ready.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
