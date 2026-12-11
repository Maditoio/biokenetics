import {
  boolean,
  date,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  emailVerified: boolean("emailVerified").notNull(),
  image: text("image"),
  createdAt: timestamp("createdAt", { withTimezone: true }).notNull(),
  updatedAt: timestamp("updatedAt", { withTimezone: true }).notNull(),
  twoFactorEnabled: boolean("twoFactorEnabled"),
});

export const session = pgTable("session", {
  id: text("id").primaryKey(),
  expiresAt: timestamp("expiresAt", { withTimezone: true }).notNull(),
  token: text("token").notNull(),
  createdAt: timestamp("createdAt", { withTimezone: true }).notNull(),
  updatedAt: timestamp("updatedAt", { withTimezone: true }).notNull(),
  ipAddress: text("ipAddress"),
  userAgent: text("userAgent"),
  userId: text("userId").notNull(),
});

export const account = pgTable("account", {
  id: text("id").primaryKey(),
  accountId: text("accountId").notNull(),
  providerId: text("providerId").notNull(),
  userId: text("userId").notNull(),
  accessToken: text("accessToken"),
  refreshToken: text("refreshToken"),
  idToken: text("idToken"),
  accessTokenExpiresAt: timestamp("accessTokenExpiresAt", { withTimezone: true }),
  refreshTokenExpiresAt: timestamp("refreshTokenExpiresAt", { withTimezone: true }),
  scope: text("scope"),
  password: text("password"),
  createdAt: timestamp("createdAt", { withTimezone: true }).notNull(),
  updatedAt: timestamp("updatedAt", { withTimezone: true }).notNull(),
});

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expiresAt", { withTimezone: true }).notNull(),
  createdAt: timestamp("createdAt", { withTimezone: true }),
  updatedAt: timestamp("updatedAt", { withTimezone: true }),
});

export const twoFactor = pgTable("twoFactor", {
  id: text("id").primaryKey(),
  secret: text("secret").notNull(),
  backupCodes: text("backupCodes").notNull(),
  userId: text("userId").notNull(),
  verified: boolean("verified"),
});

export const platformOperators = pgTable("platform_operators", {
  userId: text("user_id").primaryKey(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const practices = pgTable("practices", {
  id: uuid("id").primaryKey().defaultRandom(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const practiceSettings = pgTable("practice_settings", {
  practiceId: uuid("practice_id").primaryKey(),
  displayName: text("display_name").notNull(),
  timezone: text("timezone").notNull().default("Africa/Johannesburg"),
  currency: text("currency").notNull().default("ZAR"),
  invoicePrefix: text("invoice_prefix").notNull().default("INV"),
  invoiceNext: integer("invoice_next").notNull().default(1),
  fileIdNext: integer("file_id_next").notNull().default(1),
  fileSizeLimit: integer("file_size_limit").notNull().default(5_000_000),
  address: text("address").notNull().default(""),
  phone: text("phone").notNull().default(""),
  email: text("email").notNull().default(""),
  invoiceFooter: text("invoice_footer").notNull().default(""),
  whatsappEnabled: boolean("whatsapp_enabled").notNull().default(false),
  whatsappPhoneNumberId: text("whatsapp_phone_number_id").notNull().default(""),
  whatsappDisplayNumber: text("whatsapp_display_number").notNull().default(""),
  whatsappAccessTokenEncrypted: text("whatsapp_access_token_encrypted"),
  whatsappVerifyTokenHash: text("whatsapp_verify_token_hash"),
  whatsappAppSecretEncrypted: text("whatsapp_app_secret_encrypted"),
  whatsappRemindersEnabled: boolean("whatsapp_reminders_enabled").notNull().default(false),
  whatsappReminderHours: integer("whatsapp_reminder_hours").notNull().default(24),
  bookingOpen: text("booking_open").notNull().default("08:00"),
  bookingClose: text("booking_close").notNull().default("17:00"),
  bookingSlotMinutes: integer("booking_slot_minutes").notNull().default(45),
  bookingDays: text("booking_days").notNull().default("1,2,3,4,5"),
  logoPath: text("logo_path"),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const whatsappRoutes = pgTable("whatsapp_routes", {
  phoneNumberId: text("phone_number_id").primaryKey(),
  practiceId: uuid("practice_id").notNull().unique(),
  verifyTokenHash: text("verify_token_hash").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const whatsappConversations = pgTable("whatsapp_conversations", {
  id: uuid("id").primaryKey().defaultRandom(),
  practiceId: uuid("practice_id").notNull(),
  phone: text("phone").notNull(),
  patientId: uuid("patient_id"),
  locale: text("locale").notNull().default("en"),
  state: text("state").notNull().default("menu"),
  draft: jsonb("draft").notNull().default({}),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const whatsappMessages = pgTable("whatsapp_messages", {
  id: uuid("id").primaryKey().defaultRandom(),
  practiceId: uuid("practice_id").notNull(),
  conversationId: uuid("conversation_id"),
  appointmentId: uuid("appointment_id"),
  direction: text("direction").notNull(),
  phone: text("phone").notNull(),
  body: text("body").notNull(),
  status: text("status").notNull().default("stored"),
  providerMessageId: text("provider_message_id"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const whatsappReminders = pgTable("whatsapp_reminders", {
  id: uuid("id").primaryKey().defaultRandom(),
  practiceId: uuid("practice_id").notNull(),
  appointmentId: uuid("appointment_id").notNull(),
  patientId: uuid("patient_id").notNull(),
  status: text("status").notNull().default("queued"),
  sentAt: timestamp("sent_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const roles = pgTable("roles", {
  id: uuid("id").primaryKey().defaultRandom(),
  practiceId: uuid("practice_id").notNull(),
  key: text("key").notNull(),
  name: text("name").notNull(),
  protected: boolean("protected").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const roleGrants = pgTable("role_grants", {
  practiceId: uuid("practice_id").notNull(),
  roleId: uuid("role_id").notNull(),
  permissionKey: text("permission_key").notNull(),
});

export const memberships = pgTable("memberships", {
  id: uuid("id").primaryKey().defaultRandom(),
  practiceId: uuid("practice_id").notNull(),
  userId: text("user_id").notNull(),
  roleId: uuid("role_id").notNull(),
  status: text("status").notNull().default("active"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const invitations = pgTable("invitations", {
  id: uuid("id").primaryKey().defaultRandom(),
  practiceId: uuid("practice_id").notNull(),
  email: text("email").notNull(),
  roleId: uuid("role_id").notNull(),
  tokenHash: text("token_hash").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  acceptedAt: timestamp("accepted_at", { withTimezone: true }),
  invitedBy: text("invited_by"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const auditEvents = pgTable("audit_events", {
  id: uuid("id").primaryKey().defaultRandom(),
  practiceId: uuid("practice_id"),
  actorId: text("actor_id"),
  action: text("action").notNull(),
  targetType: text("target_type").notNull(),
  targetId: text("target_id"),
  outcome: text("outcome").notNull(),
  reason: text("reason"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const patients = pgTable(
  "patients",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    practiceId: uuid("practice_id").notNull(),
    fileId: text("file_id").notNull(),
    firstName: text("first_name").notNull(),
    surname: text("surname").notNull(),
    saIdEncrypted: text("sa_id_encrypted"),
    saIdLookup: text("sa_id_lookup"),
    saIdLast4: text("sa_id_last4"),
    dateOfBirth: date("date_of_birth").notNull(),
    gender: text("gender").notNull(),
    phone: text("phone").notNull().default(""),
    email: text("email").notNull().default(""),
    address: text("address").notNull().default(""),
    medicalAidName: text("medical_aid_name").notNull().default(""),
    medicalAidNumber: text("medical_aid_number").notNull().default(""),
    primaryCondition: text("primary_condition").notNull().default(""),
    referringSource: text("referring_source").notNull().default(""),
    registrationDate: date("registration_date").notNull(),
    status: text("status").notNull().default("active"),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    version: integer("version").notNull().default(1),
    createdBy: text("created_by").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("patients_practice_file").on(table.practiceId, table.fileId)],
);

export const medicalHistories = pgTable("medical_histories", {
  id: uuid("id").primaryKey().defaultRandom(),
  practiceId: uuid("practice_id").notNull(),
  patientId: uuid("patient_id").notNull(),
  versionNumber: integer("version_number").notNull(),
  payload: jsonb("payload").notNull(),
  status: text("status").notNull().default("signed"),
  authorId: text("author_id").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const attachments = pgTable("attachments", {
  id: uuid("id").primaryKey().defaultRandom(),
  practiceId: uuid("practice_id").notNull(),
  patientId: uuid("patient_id").notNull(),
  recordType: text("record_type"),
  recordId: uuid("record_id"),
  originalName: text("original_name").notNull(),
  blobPath: text("blob_path").notNull(),
  contentType: text("content_type").notNull(),
  sizeBytes: integer("size_bytes").notNull(),
  checksum: text("checksum").notNull(),
  uploaderId: text("uploader_id").notNull(),
  status: text("status").notNull().default("pending"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const assessments = pgTable("assessments", {
  id: uuid("id").primaryKey().defaultRandom(),
  practiceId: uuid("practice_id").notNull(),
  patientId: uuid("patient_id").notNull(),
  careDate: date("care_date").notNull(),
  payload: jsonb("payload").notNull(),
  status: text("status").notNull().default("draft"),
  authorId: text("author_id").notNull(),
  signedAt: timestamp("signed_at", { withTimezone: true }),
  signedBy: text("signed_by"),
  version: integer("version").notNull().default(1),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const clinicalAmendments = pgTable("clinical_amendments", {
  id: uuid("id").primaryKey().defaultRandom(),
  practiceId: uuid("practice_id").notNull(),
  patientId: uuid("patient_id").notNull(),
  recordType: text("record_type").notNull(),
  recordId: uuid("record_id").notNull(),
  authorId: text("author_id").notNull(),
  reason: text("reason").notNull(),
  priorPayload: jsonb("prior_payload").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const soapNotes = pgTable("soap_notes", {
  id: uuid("id").primaryKey().defaultRandom(),
  practiceId: uuid("practice_id").notNull(),
  patientId: uuid("patient_id").notNull(),
  careDate: date("care_date").notNull(),
  assessmentId: uuid("assessment_id"),
  sessionId: uuid("session_id"),
  reassessmentId: uuid("reassessment_id"),
  subjective: text("subjective").notNull().default(""),
  objective: text("objective").notNull().default(""),
  assessment: text("assessment").notNull().default(""),
  plan: text("plan").notNull().default(""),
  status: text("status").notNull().default("draft"),
  authorId: text("author_id").notNull(),
  signedAt: timestamp("signed_at", { withTimezone: true }),
  signedBy: text("signed_by"),
  version: integer("version").notNull().default(1),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const treatmentSessions = pgTable("treatment_sessions", {
  id: uuid("id").primaryKey().defaultRandom(),
  practiceId: uuid("practice_id").notNull(),
  patientId: uuid("patient_id").notNull(),
  appointmentId: uuid("appointment_id"),
  careDate: date("care_date").notNull(),
  startTime: text("start_time").notNull().default(""),
  endTime: text("end_time").notNull().default(""),
  treatedCondition: text("treated_condition").notNull().default(""),
  interventions: text("interventions").notNull().default(""),
  dosage: text("dosage").notNull().default(""),
  activityKind: text("activity_kind").notNull().default("performed"),
  tolerance: text("tolerance").notNull().default(""),
  painBefore: text("pain_before").notNull().default(""),
  painAfter: text("pain_after").notNull().default(""),
  adverseEvents: text("adverse_events").notNull().default(""),
  nextRecommendations: text("next_recommendations").notNull().default(""),
  status: text("status").notNull().default("draft"),
  authorId: text("author_id").notNull(),
  signedAt: timestamp("signed_at", { withTimezone: true }),
  signedBy: text("signed_by"),
  version: integer("version").notNull().default(1),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const exerciseProgrammes = pgTable("exercise_programmes", {
  id: uuid("id").primaryKey().defaultRandom(),
  practiceId: uuid("practice_id").notNull(),
  patientId: uuid("patient_id").notNull(),
  name: text("name").notNull(),
  status: text("status").notNull().default("draft"),
  authorId: text("author_id").notNull(),
  version: integer("version").notNull().default(1),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const programmeVersions = pgTable("programme_versions", {
  id: uuid("id").primaryKey().defaultRandom(),
  practiceId: uuid("practice_id").notNull(),
  programmeId: uuid("programme_id").notNull(),
  patientId: uuid("patient_id").notNull(),
  versionNumber: integer("version_number").notNull(),
  issueDate: date("issue_date"),
  reviewDate: date("review_date"),
  status: text("status").notNull().default("draft"),
  publishedAt: timestamp("published_at", { withTimezone: true }),
  authorId: text("author_id").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const programmeItems = pgTable("programme_items", {
  id: uuid("id").primaryKey().defaultRandom(),
  practiceId: uuid("practice_id").notNull(),
  versionId: uuid("version_id").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
  name: text("name").notNull(),
  description: text("description").notNull().default(""),
  setsReps: text("sets_reps").notNull().default(""),
  frequency: text("frequency").notNull().default(""),
  resistance: text("resistance").notNull().default(""),
  instructions: text("instructions").notNull().default(""),
  precautions: text("precautions").notNull().default(""),
});

export const reassessments = pgTable("reassessments", {
  id: uuid("id").primaryKey().defaultRandom(),
  practiceId: uuid("practice_id").notNull(),
  patientId: uuid("patient_id").notNull(),
  careDate: date("care_date").notNull(),
  payload: jsonb("payload").notNull(),
  status: text("status").notNull().default("draft"),
  authorId: text("author_id").notNull(),
  signedAt: timestamp("signed_at", { withTimezone: true }),
  signedBy: text("signed_by"),
  version: integer("version").notNull().default(1),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const discharges = pgTable("discharges", {
  id: uuid("id").primaryKey().defaultRandom(),
  practiceId: uuid("practice_id").notNull(),
  patientId: uuid("patient_id").notNull(),
  careDate: date("care_date").notNull(),
  status: text("status").notNull().default("completed"),
  goalOutcomes: text("goal_outcomes").notNull().default(""),
  recommendations: text("recommendations").notNull().default(""),
  followUp: text("follow_up").notNull().default(""),
  recordStatus: text("record_status").notNull().default("signed"),
  reopenedAt: timestamp("reopened_at", { withTimezone: true }),
  reopenReason: text("reopen_reason"),
  authorId: text("author_id").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const appointments = pgTable("appointments", {
  id: uuid("id").primaryKey().defaultRandom(),
  practiceId: uuid("practice_id").notNull(),
  patientId: uuid("patient_id").notNull(),
  practitionerId: text("practitioner_id"),
  startsAt: timestamp("starts_at", { withTimezone: true }).notNull(),
  endsAt: timestamp("ends_at", { withTimezone: true }).notNull(),
  type: text("type").notNull().default("treatment"),
  status: text("status").notNull().default("booked"),
  reason: text("reason").notNull().default(""),
  notes: text("notes").notNull().default(""),
  overlapOverride: boolean("overlap_override").notNull().default(false),
  createdBy: text("created_by").notNull(),
  version: integer("version").notNull().default(1),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const appointmentStatusHistory = pgTable("appointment_status_history", {
  id: uuid("id").primaryKey().defaultRandom(),
  practiceId: uuid("practice_id").notNull(),
  appointmentId: uuid("appointment_id").notNull(),
  fromStatus: text("from_status"),
  toStatus: text("to_status").notNull(),
  actorId: text("actor_id").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const invoices = pgTable("invoices", {
  id: uuid("id").primaryKey().defaultRandom(),
  practiceId: uuid("practice_id").notNull(),
  patientId: uuid("patient_id").notNull(),
  number: text("number").notNull(),
  invoiceDate: date("invoice_date").notNull(),
  status: text("status").notNull().default("draft"),
  issuedSnapshot: jsonb("issued_snapshot"),
  version: integer("version").notNull().default(1),
  createdBy: text("created_by").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const invoiceLines = pgTable("invoice_lines", {
  id: uuid("id").primaryKey().defaultRandom(),
  practiceId: uuid("practice_id").notNull(),
  invoiceId: uuid("invoice_id").notNull(),
  patientId: uuid("patient_id").notNull(),
  description: text("description").notNull(),
  serviceDate: date("service_date").notNull(),
  amountCents: integer("amount_cents").notNull(),
  treatmentSessionId: uuid("treatment_session_id"),
});

export const payments = pgTable("payments", {
  id: uuid("id").primaryKey().defaultRandom(),
  practiceId: uuid("practice_id").notNull(),
  invoiceId: uuid("invoice_id").notNull(),
  patientId: uuid("patient_id").notNull(),
  amountCents: integer("amount_cents").notNull(),
  payerType: text("payer_type").notNull(),
  method: text("method").notNull(),
  paidOn: date("paid_on").notNull(),
  reference: text("reference").notNull().default(""),
  idempotencyKey: text("idempotency_key").notNull(),
  reversedAt: timestamp("reversed_at", { withTimezone: true }),
  createdBy: text("created_by").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const paymentReversals = pgTable("payment_reversals", {
  id: uuid("id").primaryKey().defaultRandom(),
  practiceId: uuid("practice_id").notNull(),
  paymentId: uuid("payment_id").notNull(),
  reason: text("reason").notNull(),
  actorId: text("actor_id").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const claims = pgTable("claims", {
  id: uuid("id").primaryKey().defaultRandom(),
  practiceId: uuid("practice_id").notNull(),
  invoiceId: uuid("invoice_id").notNull(),
  patientId: uuid("patient_id").notNull(),
  reference: text("reference").notNull(),
  status: text("status").notNull().default("not_submitted"),
  notes: text("notes").notNull().default(""),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const claimStatusHistory = pgTable("claim_status_history", {
  id: uuid("id").primaryKey().defaultRandom(),
  practiceId: uuid("practice_id").notNull(),
  claimId: uuid("claim_id").notNull(),
  fromStatus: text("from_status"),
  toStatus: text("to_status").notNull(),
  note: text("note").notNull().default(""),
  actorId: text("actor_id").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const claimLines = pgTable("claim_lines", {
  id: uuid("id").primaryKey().defaultRandom(),
  practiceId: uuid("practice_id").notNull(),
  claimId: uuid("claim_id").notNull(),
  invoiceLineId: uuid("invoice_line_id").notNull(),
});

export const progressReports = pgTable("progress_reports", {
  id: uuid("id").primaryKey().defaultRandom(),
  practiceId: uuid("practice_id").notNull(),
  patientId: uuid("patient_id").notNull(),
  periodStart: date("period_start").notNull(),
  periodEnd: date("period_end").notNull(),
  status: text("status").notNull().default("draft"),
  baseline: text("baseline").notNull().default(""),
  treatment: text("treatment").notNull().default(""),
  findings: text("findings").notNull().default(""),
  progress: text("progress").notNull().default(""),
  recommendations: text("recommendations").notNull().default(""),
  clinicianName: text("clinician_name").notNull().default(""),
  pdfPath: text("pdf_path"),
  authorId: text("author_id").notNull(),
  issuedAt: timestamp("issued_at", { withTimezone: true }),
  version: integer("version").notNull().default(1),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
