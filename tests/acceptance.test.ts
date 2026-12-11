import { beforeAll, describe, expect, it } from "vitest";
import { Pool } from "pg";
import "./setup-env";
import { loadWorkspace, listMemberships, type SessionUser, type Workspace } from "../src/lib/access";
import { getAppPool } from "../src/lib/db/client";
import { withRuntime, withTenant } from "../src/lib/db/tenant";
import { AppError } from "../src/lib/errors";
import { STARTER_ROLES } from "../src/lib/permissions";
import { getPatient, listPatientOptions, registerPatient, searchPatients } from "../src/lib/services/patients";
import {
  createAssessment,
  createDischarge,
  createProgramme,
  createReassessment,
  createSession,
  createSoap,
  listHistory,
  listSoap,
  publishProgramme,
  saveHistory,
  signAssessment,
  signReassessment,
  signSession,
  signSoap,
} from "../src/lib/services/clinical";
import { listAppointments } from "../src/lib/services/schedule";
import {
  createInvoice,
  getInvoice,
  issueInvoice,
  recordPayment,
  reversePayment,
} from "../src/lib/services/finance";
import { downloadAttachment, listAttachments, setAttachmentStatus, uploadAttachment } from "../src/lib/services/attachments";
import { createReportDraft, downloadReport, issueReport } from "../src/lib/services/reports";
import { assignRole, listMembers, listRoles, saveRoleGrants } from "../src/lib/services/admin";

const admin = new Pool({ connectionString: process.env.SEED_DATABASE_URL || "postgresql://127.0.0.1:5432/biokinetics" });

async function userByEmail(email: string): Promise<SessionUser> {
  const result = await admin.query(`SELECT id, name, email, "twoFactorEnabled" FROM "user" WHERE email = $1`, [email]);
  const row = result.rows[0];
  return { id: row.id, name: row.name, email: row.email, twoFactorEnabled: Boolean(row.twoFactorEnabled) };
}

async function workspace(email: string, slug: string): Promise<Workspace> {
  const current = await userByEmail(email);
  const loaded = await loadWorkspace(slug, current);
  if (!loaded) throw new Error(`No workspace for ${email} at ${slug}`);
  return loaded;
}

async function patientId(slug: string, fileId: string): Promise<string> {
  const result = await admin.query(
    `SELECT patients.id FROM patients JOIN practices ON practices.id = patients.practice_id WHERE practices.slug = $1 AND patients.file_id = $2`,
    [slug, fileId],
  );
  return result.rows[0].id as string;
}

function luhnCheckDigit(body: string): string {
  const digits = `${body}0`;
  let sum = 0;
  let alternate = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let n = Number(digits[i]);
    if (alternate) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alternate = !alternate;
  }
  return String((10 - (sum % 10)) % 10);
}

function saId(sequence: string): string {
  const body = `900412${sequence}08`;
  return `${body}${luhnCheckDigit(body)}`;
}

function uniqueSequence(): string {
  return String(1000 + (Date.now() % 8000)).padStart(4, "0");
}

beforeAll(async () => {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is required");
});

describe("practice access and isolation", () => {
  it("routes a single membership and lists both memberships for a multi-practice user", async () => {
    const clinician = await userByEmail("yuki.t@example.com");
    const single = (await listMemberships(clinician.id)).filter((row) => row.status === "active");
    expect(single).toHaveLength(1);
    expect(single[0].slug).toBe("hashona");

    const multi = await userByEmail("hannah.h@example.com");
    const both = (await listMemberships(multi.id)).filter((row) => row.status === "active");
    expect(both.map((row) => row.slug).sort()).toEqual(["hashona", "riverside"]);
  });

  it("does not open a workspace for a suspended membership", async () => {
    const suspended = await userByEmail("omar.l@example.org");
    expect(await loadWorkspace("hashona", suspended)).toBeNull();
  });

  it("hides another practice record behind the same not-found result", async () => {
    const clinician = await workspace("yuki.t@example.com", "hashona");
    const foreign = await patientId("riverside", "000001");
    await expect(getPatient(clinician, foreign)).rejects.toMatchObject({ key: "errors.notFound", status: 404 });
    const missing = "00000000-0000-4000-8000-000000000000";
    await expect(getPatient(clinician, missing)).rejects.toMatchObject({ key: "errors.notFound", status: 404 });
  });

  it("rejects a cross-practice write and keeps tenant context off a reused connection", async () => {
    const clinician = await workspace("yuki.t@example.com", "hashona");
    const riverside = await admin.query(`SELECT id FROM practices WHERE slug = 'riverside'`);
    await expect(
      withTenant({ practiceId: clinician.practiceId, userId: clinician.user.id }, async ({ client }) => {
        await client.query(
          `INSERT INTO patients (practice_id, file_id, first_name, surname, date_of_birth, gender, registration_date, created_by)
           VALUES ($1, '009999', 'Cross', 'Practice', '1990-04-12', 'unspecified', '2026-01-15', $2)`,
          [riverside.rows[0].id, clinician.user.id],
        );
      }),
    ).rejects.toBeTruthy();

    const visible = await withTenant({ practiceId: clinician.practiceId, userId: clinician.user.id }, async ({ client }) => {
      const rows = await client.query(`SELECT file_id, first_name FROM patients WHERE file_id = '000001'`);
      return rows.rows;
    });
    expect(visible).toHaveLength(1);
    expect(visible[0].first_name).toBe("Amina");

    const leaked = await withRuntime(async ({ client }) => {
      const rows = await client.query(`SELECT id FROM patients`);
      return rows.rowCount;
    });
    expect(leaked).toBe(0);

    const pool = getAppPool();
    const client = await pool.connect();
    try {
      const rows = await client.query(`SELECT id FROM patients`);
      expect(rows.rowCount).toBe(0);
    } finally {
      client.release();
    }
  });
});

describe("permission boundaries", () => {
  it("lets an appointment-only grant read appointments and blocks patient search", async () => {
    const clinician = await workspace("yuki.t@example.com", "hashona");
    const limited: Workspace = {
      ...clinician,
      grants: new Set(["appointments.read", "appointments.create"]),
      roleKey: "appointments_only",
    };
    await expect(listAppointments(limited, {})).resolves.toEqual(expect.any(Array));
    await expect(searchPatients(limited, "", "active")).rejects.toBeInstanceOf(AppError);
    await expect(listPatientOptions(limited)).rejects.toMatchObject({ status: 403 });
  });

  it("blocks reception from clinical notes", async () => {
    const reception = await workspace("fiona.g@example.net", "hashona");
    const id = await patientId("hashona", "000001");
    await expect(listSoap(reception, id)).rejects.toMatchObject({ status: 403 });
    await expect(listHistory(reception, id)).rejects.toMatchObject({ status: 403 });
  });

  it("blocks billing from clinical files", async () => {
    const billing = await workspace("yosef.c@example.com", "hashona");
    const id = await patientId("hashona", "000001");
    await expect(listAttachments(billing, id)).rejects.toMatchObject({ status: 403 });
    const patient = await getPatient(billing, id);
    expect(patient.primaryCondition).toBe("");
    expect(patient.fileId).toBe("000001");
  });

  it("rejects role escalation and protects the last owner", async () => {
    const owner = await workspace("olivia.t@example.org", "hashona");
    const roles = await listRoles(owner);
    const receptionRole = roles.find((role) => role.key === "reception");
    expect(receptionRole).toBeTruthy();
    const adminWorkspace: Workspace = {
      ...owner,
      roleKey: "practice_admin",
      grants: new Set(STARTER_ROLES.find((role) => role.key === "practice_admin")!.grants),
    };
    await expect(
      saveRoleGrants(adminWorkspace, receptionRole!.id, ["patients.read", "invoices.read", "invoices.issue"]),
    ).rejects.toMatchObject({
      key: "members.escalation",
    });

    const members = await listMembers(owner);
    const ownerMember = members.find((member) => member.roleKey === "owner" && member.email === "olivia.t@example.org");
    const clinicianRole = roles.find((role) => role.key === "clinician");
    await expect(assignRole(owner, ownerMember!.id, clinicianRole!.id, "Test reassignment")).rejects.toMatchObject({
      key: "members.lastOwner",
    });
  });
});

describe("patient identity", () => {
  it("rejects a duplicate South African ID in the same practice", async () => {
    const clinician = await workspace("yuki.t@example.com", "hashona");
    const identity = saId(uniqueSequence());
    const first = await registerPatient(clinician, {
      firstName: "Naledi",
      surname: "Identity",
      saId: identity,
      dateOfBirth: "1990-04-12",
      gender: "unspecified",
      phone: "0110001000",
      registrationDate: "2026-02-01",
      confirmDuplicate: true,
    });
    expect(first.fileId).toMatch(/^\d{6}$/);
    await expect(
      registerPatient(clinician, {
        firstName: "Other",
        surname: "Person",
        saId: identity,
        dateOfBirth: "1990-04-12",
        gender: "unspecified",
        registrationDate: "2026-02-02",
        confirmDuplicate: true,
      }),
    ).rejects.toMatchObject({ key: "patients.exactDuplicate" });

    const riverside = await workspace("peta.w@example.com", "riverside");
    const otherPractice = await registerPatient(riverside, {
      firstName: "Naledi",
      surname: "Identity",
      saId: identity,
      dateOfBirth: "1990-04-12",
      gender: "unspecified",
      registrationDate: "2026-02-01",
      confirmDuplicate: true,
    });
    expect(otherPractice.id).not.toBe(first.id);
  });
});

describe("care path, billing, and files", () => {
  it("completes care through an issued report, invoice balance, reversal, and attachment clearance", async () => {
    const clinician = await workspace("yuki.t@example.com", "hashona");
    const billing = await workspace("yosef.c@example.com", "hashona");
    const patient = await registerPatient(clinician, {
      firstName: "Care",
      surname: "Path",
      dateOfBirth: "1988-06-03",
      gender: "unspecified",
      phone: "0110002000",
      registrationDate: "2026-03-01",
      primaryCondition: "Demonstration referral",
      confirmDuplicate: true,
    });

    await saveHistory(clinician, patient.id, {
      history: "Demonstration history",
      investigations: "None recorded",
      referrals: "Referring clinician",
      clearance: "Cleared for demonstration care",
    });
    const assessment = await createAssessment(clinician, patient.id, "2026-03-02", {
      interpretation: "Baseline demonstration assessment",
      goals: "Restore activity",
    });
    await signAssessment(clinician, patient.id, assessment.id);
    const session = await createSession(clinician, patient.id, {
      careDate: "2026-03-04",
      interventions: "Demonstration exercise session",
      treatedCondition: "Demonstration referral",
    });
    await signSession(clinician, patient.id, session.id);
    const soap = await createSoap(clinician, patient.id, {
      careDate: "2026-03-04",
      subjective: "Demonstration subjective note",
      objective: "Demonstration objective note",
      assessment: "Demonstration assessment note",
      plan: "Continue programme",
      assessmentId: assessment.id,
      sessionId: session.id,
    });
    await signSoap(clinician, patient.id, soap.id);
    const programme = await createProgramme(clinician, patient.id, {
      name: "Demonstration programme",
      items: [{ name: "Sit to stand", setsReps: "3 x 8" }],
    });
    const versions = await admin.query(`SELECT id FROM programme_versions WHERE programme_id = $1`, [programme.id]);
    await publishProgramme(clinician, patient.id, programme.id, versions.rows[0].id);
    const review = await createReassessment(clinician, patient.id, "2026-03-18", {
      interpretation: "Follow-up demonstration findings",
      progress: "Activity tolerance recorded",
      plan: "Continue current plan",
    });
    await signReassessment(clinician, patient.id, review.id);
    await createDischarge(clinician, patient.id, {
      careDate: "2026-03-20",
      status: "completed",
      goalOutcomes: "Goals reviewed",
      recommendations: "Home programme",
      followUp: "As needed",
    });

    const report = await createReportDraft(clinician, patient.id, "2026-03-01", "2026-03-20");
    await issueReport(clinician, patient.id, report.id);
    const pdf = await downloadReport(clinician, report.id);
    expect(pdf.bytes.subarray(0, 4).toString()).toBe("%PDF");
    expect(pdf.fileId).toBe(patient.fileId);

    const invoice = await createInvoice(billing, {
      patientId: patient.id,
      invoiceDate: "2026-03-20",
      lines: [{ description: "Demonstration care", serviceDate: "2026-03-20", amountCents: 100000 }],
    });
    await issueInvoice(billing, invoice.id);
    const first = await recordPayment(billing, invoice.id, {
      amountCents: 25000,
      payerType: "patient",
      method: "eft",
      paidOn: "2026-03-21",
      reference: "PAY-250",
      idempotencyKey: `pay-250-${invoice.id}`,
    });
    const duplicate = await recordPayment(billing, invoice.id, {
      amountCents: 25000,
      payerType: "patient",
      method: "eft",
      paidOn: "2026-03-21",
      reference: "PAY-250",
      idempotencyKey: `pay-250-${invoice.id}`,
    });
    expect(duplicate.id).toBe(first.id);
    await recordPayment(billing, invoice.id, {
      amountCents: 50000,
      payerType: "medical_aid",
      method: "eft",
      paidOn: "2026-03-22",
      reference: "PAY-500",
      idempotencyKey: `pay-500-${invoice.id}`,
    });
    const afterPayments = await getInvoice(billing, invoice.id);
    expect(afterPayments.balance).toBe(25000);
    await expect(
      recordPayment(billing, invoice.id, {
        amountCents: 25001,
        payerType: "patient",
        method: "cash",
        paidOn: "2026-03-23",
        reference: "OVER",
        idempotencyKey: `over-${invoice.id}`,
      }),
    ).rejects.toMatchObject({ key: "invoice.overpayment" });

    await reversePayment(billing, first.id, "Demonstration reversal");
    const afterReversal = await getInvoice(billing, invoice.id);
    expect(afterReversal.balance).toBe(50000);

    const png = Buffer.from(
      "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082",
      "hex",
    );
    const uploaded = await uploadAttachment(clinician, patient.id, { name: "clearance.png", bytes: png });
    expect(uploaded.status).toBe("pending");
    await expect(downloadAttachment(clinician, uploaded.id)).rejects.toMatchObject({ key: "attachment.blocked" });
    await setAttachmentStatus(clinician, uploaded.id, "cleared");
    const downloaded = await downloadAttachment(clinician, uploaded.id);
    expect(downloaded.bytes.equals(png)).toBe(true);
  });
});
