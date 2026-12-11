import { randomUUID } from "crypto";
import { config } from "dotenv";
import { hashPassword } from "better-auth/crypto";
import { Pool } from "pg";
import { STARTER_ROLES } from "../src/lib/permissions";

config({ path: ".env.local" });
config();

const password = "DemoPass123!";

async function upsertUser(pool: Pool, name: string, email: string) {
  const existing = await pool.query(`SELECT id FROM "user" WHERE email = $1`, [email]);
  if (existing.rows[0]) return existing.rows[0].id as string;
  const id = randomUUID();
  const now = new Date();
  await pool.query(
    `INSERT INTO "user" (id, name, email, "emailVerified", "createdAt", "updatedAt", "twoFactorEnabled")
     VALUES ($1, $2, $3, true, $4, $4, false)`,
    [id, name, email, now],
  );
  await pool.query(
    `INSERT INTO "account" (id, "accountId", "providerId", "userId", password, "createdAt", "updatedAt")
     VALUES ($1, $2, 'credential', $2, $3, $4, $4)`,
    [randomUUID(), id, await hashPassword(password), now],
  );
  return id;
}

async function createPractice(pool: Pool, slug: string, name: string) {
  const existing = await pool.query(`SELECT id FROM practices WHERE slug = $1`, [slug]);
  if (existing.rows[0]) return existing.rows[0].id as string;
  const created = await pool.query(`INSERT INTO practices (slug, name) VALUES ($1, $2) RETURNING id`, [slug, name]);
  const practiceId = created.rows[0].id as string;
  await pool.query(`INSERT INTO practice_settings (practice_id, display_name) VALUES ($1, $2)`, [practiceId, name]);
  for (const starter of STARTER_ROLES) {
    const role = await pool.query(
      `INSERT INTO roles (practice_id, key, name, protected) VALUES ($1, $2, $3, $4) RETURNING id`,
      [practiceId, starter.key, starter.key, starter.protected],
    );
    for (const grant of starter.grants) {
      await pool.query(`INSERT INTO role_grants (practice_id, role_id, permission_key) VALUES ($1, $2, $3)`, [
        practiceId,
        role.rows[0].id,
        grant,
      ]);
    }
  }
  return practiceId;
}

async function roleId(pool: Pool, practiceId: string, key: string) {
  const result = await pool.query(`SELECT id FROM roles WHERE practice_id = $1 AND key = $2`, [practiceId, key]);
  return result.rows[0].id as string;
}

async function addMember(pool: Pool, practiceId: string, userId: string, key: string, status = "active") {
  await pool.query(
    `INSERT INTO memberships (practice_id, user_id, role_id, status)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (practice_id, user_id) DO NOTHING`,
    [practiceId, userId, await roleId(pool, practiceId, key), status],
  );
}

async function addPatient(pool: Pool, practiceId: string, createdBy: string, fileId: string, firstName: string, surname: string) {
  await pool.query(
    `INSERT INTO patients (
      practice_id, file_id, first_name, surname, date_of_birth, gender, phone, email, address,
      primary_condition, referring_source, registration_date, created_by
    ) VALUES ($1, $2, $3, $4, '1990-04-12', 'unspecified', '0100000000', '', '', 'Demonstration record', 'Seed', '2026-01-15', $5)
    ON CONFLICT (practice_id, file_id) DO NOTHING`,
    [practiceId, fileId, firstName, surname, createdBy],
  );
  await pool.query(`UPDATE practice_settings SET file_id_next = GREATEST(file_id_next, 3) WHERE practice_id = $1`, [practiceId]);
}

async function main() {
  const url = process.env.SEED_DATABASE_URL || "postgresql://127.0.0.1:5432/biokinetics";
  const pool = new Pool({ connectionString: url });
  try {
    const operator = await upsertUser(pool, "Platform Operator", "zara.a@example.net");
    await pool.query(`INSERT INTO platform_operators (user_id) VALUES ($1) ON CONFLICT DO NOTHING`, [operator]);

    const hashona = await createPractice(pool, "hashona", "Hashona Biokinetics");
    const riverside = await createPractice(pool, "riverside", "Riverside Biokinetics");

    const owner = await upsertUser(pool, "Demo Owner", "olivia.t@example.org");
    const clinician = await upsertUser(pool, "Demo Clinician", "yuki.t@example.com");
    const reception = await upsertUser(pool, "Demo Reception", "fiona.g@example.net");
    const billing = await upsertUser(pool, "Demo Billing", "yosef.c@example.com");
    const multi = await upsertUser(pool, "Demo Multi Practice", "hannah.h@example.com");
    const suspended = await upsertUser(pool, "Demo Suspended", "omar.l@example.org");
    const riversideOwner = await upsertUser(pool, "Riverside Owner", "peta.w@example.com");

    await addMember(pool, hashona, owner, "owner");
    await addMember(pool, hashona, clinician, "clinician");
    await addMember(pool, hashona, reception, "reception");
    await addMember(pool, hashona, billing, "billing");
    await addMember(pool, hashona, multi, "clinician");
    await addMember(pool, hashona, suspended, "clinician", "suspended");
    await addMember(pool, riverside, riversideOwner, "owner");
    await addMember(pool, riverside, multi, "clinician");

    await addPatient(pool, hashona, owner, "000001", "Amina", "Demo");
    await addPatient(pool, hashona, owner, "000002", "Lebo", "Sample");
    await addPatient(pool, riverside, riversideOwner, "000001", "Chris", "Example");

    const appointmentsOnly = await pool.query(`SELECT id FROM roles WHERE practice_id = $1 AND key = 'appointments_only'`, [hashona]);
    if (!appointmentsOnly.rows[0]) {
      const role = await pool.query(
        `INSERT INTO roles (practice_id, key, name, protected) VALUES ($1, 'appointments_only', 'appointments_only', false) RETURNING id`,
        [hashona],
      );
      for (const grant of ["appointments.read", "appointments.create"]) {
        await pool.query(`INSERT INTO role_grants (practice_id, role_id, permission_key) VALUES ($1, $2, $3)`, [
          hashona,
          role.rows[0].id,
          grant,
        ]);
      }
    }

    console.log("Seed completed with demonstration records.");
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
