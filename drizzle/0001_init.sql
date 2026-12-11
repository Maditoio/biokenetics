CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS "user" (
  "id" text PRIMARY KEY,
  "name" text NOT NULL,
  "email" text NOT NULL UNIQUE,
  "emailVerified" boolean NOT NULL,
  "image" text,
  "createdAt" timestamptz NOT NULL,
  "updatedAt" timestamptz NOT NULL,
  "twoFactorEnabled" boolean DEFAULT false
);

CREATE TABLE IF NOT EXISTS "session" (
  "id" text PRIMARY KEY,
  "expiresAt" timestamptz NOT NULL,
  "token" text NOT NULL UNIQUE,
  "createdAt" timestamptz NOT NULL,
  "updatedAt" timestamptz NOT NULL,
  "ipAddress" text,
  "userAgent" text,
  "userId" text NOT NULL REFERENCES "user"("id") ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS "account" (
  "id" text PRIMARY KEY,
  "accountId" text NOT NULL,
  "providerId" text NOT NULL,
  "userId" text NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
  "accessToken" text,
  "refreshToken" text,
  "idToken" text,
  "accessTokenExpiresAt" timestamptz,
  "refreshTokenExpiresAt" timestamptz,
  "scope" text,
  "password" text,
  "createdAt" timestamptz NOT NULL,
  "updatedAt" timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS "verification" (
  "id" text PRIMARY KEY,
  "identifier" text NOT NULL,
  "value" text NOT NULL,
  "expiresAt" timestamptz NOT NULL,
  "createdAt" timestamptz,
  "updatedAt" timestamptz
);

CREATE TABLE IF NOT EXISTS "twoFactor" (
  "id" text PRIMARY KEY,
  "secret" text NOT NULL,
  "backupCodes" text NOT NULL,
  "userId" text NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
  "verified" boolean DEFAULT true,
  "failedVerificationCount" integer DEFAULT 0,
  "lockedUntil" timestamptz
);

CREATE TABLE IF NOT EXISTS platform_operators (
  user_id text PRIMARY KEY REFERENCES "user"("id") ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS practices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS practice_settings (
  practice_id uuid PRIMARY KEY REFERENCES practices(id),
  display_name text NOT NULL,
  timezone text NOT NULL DEFAULT 'Africa/Johannesburg',
  currency text NOT NULL DEFAULT 'ZAR',
  invoice_prefix text NOT NULL DEFAULT 'INV',
  invoice_next integer NOT NULL DEFAULT 1,
  file_id_next integer NOT NULL DEFAULT 1,
  file_size_limit integer NOT NULL DEFAULT 5000000,
  address text NOT NULL DEFAULT '',
  phone text NOT NULL DEFAULT '',
  email text NOT NULL DEFAULT '',
  invoice_footer text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  practice_id uuid NOT NULL REFERENCES practices(id),
  key text NOT NULL,
  name text NOT NULL,
  protected boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (practice_id, id),
  UNIQUE (practice_id, key)
);

CREATE TABLE IF NOT EXISTS role_grants (
  practice_id uuid NOT NULL,
  role_id uuid NOT NULL,
  permission_key text NOT NULL,
  PRIMARY KEY (role_id, permission_key),
  FOREIGN KEY (practice_id, role_id) REFERENCES roles(practice_id, id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS memberships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  practice_id uuid NOT NULL REFERENCES practices(id),
  user_id text NOT NULL REFERENCES "user"("id"),
  role_id uuid NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (practice_id, user_id),
  FOREIGN KEY (practice_id, role_id) REFERENCES roles(practice_id, id)
);

CREATE TABLE IF NOT EXISTS invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  practice_id uuid NOT NULL REFERENCES practices(id),
  email text NOT NULL,
  role_id uuid NOT NULL,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  accepted_at timestamptz,
  invited_by text,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (practice_id, role_id) REFERENCES roles(practice_id, id)
);

CREATE TABLE IF NOT EXISTS audit_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  practice_id uuid REFERENCES practices(id),
  actor_id text,
  action text NOT NULL,
  target_type text NOT NULL,
  target_id text,
  outcome text NOT NULL,
  reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS patients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  practice_id uuid NOT NULL REFERENCES practices(id),
  file_id text NOT NULL,
  first_name text NOT NULL,
  surname text NOT NULL,
  sa_id_encrypted text,
  sa_id_lookup text,
  sa_id_last4 text,
  date_of_birth date NOT NULL,
  gender text NOT NULL,
  phone text NOT NULL DEFAULT '',
  email text NOT NULL DEFAULT '',
  address text NOT NULL DEFAULT '',
  medical_aid_name text NOT NULL DEFAULT '',
  medical_aid_number text NOT NULL DEFAULT '',
  primary_condition text NOT NULL DEFAULT '',
  referring_source text NOT NULL DEFAULT '',
  registration_date date NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived')),
  archived_at timestamptz,
  version integer NOT NULL DEFAULT 1,
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (practice_id, id),
  UNIQUE (practice_id, file_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS patients_practice_said
  ON patients (practice_id, sa_id_lookup)
  WHERE sa_id_lookup IS NOT NULL;

CREATE TABLE IF NOT EXISTS medical_histories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  practice_id uuid NOT NULL,
  patient_id uuid NOT NULL,
  version_number integer NOT NULL,
  payload jsonb NOT NULL,
  status text NOT NULL DEFAULT 'signed',
  author_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (practice_id, id),
  UNIQUE (practice_id, patient_id, version_number),
  FOREIGN KEY (practice_id, patient_id) REFERENCES patients(practice_id, id)
);

CREATE TABLE IF NOT EXISTS attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  practice_id uuid NOT NULL,
  patient_id uuid NOT NULL,
  record_type text,
  record_id uuid,
  original_name text NOT NULL,
  blob_path text NOT NULL,
  content_type text NOT NULL,
  size_bytes integer NOT NULL,
  checksum text NOT NULL,
  uploader_id text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'cleared', 'rejected')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (practice_id, id),
  FOREIGN KEY (practice_id, patient_id) REFERENCES patients(practice_id, id)
);

CREATE TABLE IF NOT EXISTS assessments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  practice_id uuid NOT NULL,
  patient_id uuid NOT NULL,
  care_date date NOT NULL,
  payload jsonb NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'signed')),
  author_id text NOT NULL,
  signed_at timestamptz,
  signed_by text,
  version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (practice_id, id),
  UNIQUE (practice_id, patient_id, id),
  FOREIGN KEY (practice_id, patient_id) REFERENCES patients(practice_id, id)
);

CREATE TABLE IF NOT EXISTS clinical_amendments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  practice_id uuid NOT NULL,
  patient_id uuid NOT NULL,
  record_type text NOT NULL,
  record_id uuid NOT NULL,
  author_id text NOT NULL,
  reason text NOT NULL,
  prior_payload jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (practice_id, patient_id) REFERENCES patients(practice_id, id)
);

CREATE TABLE IF NOT EXISTS reassessments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  practice_id uuid NOT NULL,
  patient_id uuid NOT NULL,
  care_date date NOT NULL,
  payload jsonb NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'signed')),
  author_id text NOT NULL,
  signed_at timestamptz,
  signed_by text,
  version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (practice_id, id),
  UNIQUE (practice_id, patient_id, id),
  FOREIGN KEY (practice_id, patient_id) REFERENCES patients(practice_id, id)
);

CREATE TABLE IF NOT EXISTS treatment_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  practice_id uuid NOT NULL,
  patient_id uuid NOT NULL,
  appointment_id uuid,
  care_date date NOT NULL,
  start_time text NOT NULL DEFAULT '',
  end_time text NOT NULL DEFAULT '',
  treated_condition text NOT NULL DEFAULT '',
  interventions text NOT NULL DEFAULT '',
  dosage text NOT NULL DEFAULT '',
  activity_kind text NOT NULL DEFAULT 'performed',
  tolerance text NOT NULL DEFAULT '',
  pain_before text NOT NULL DEFAULT '',
  pain_after text NOT NULL DEFAULT '',
  adverse_events text NOT NULL DEFAULT '',
  next_recommendations text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'signed')),
  author_id text NOT NULL,
  signed_at timestamptz,
  signed_by text,
  version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (practice_id, id),
  UNIQUE (practice_id, patient_id, id),
  FOREIGN KEY (practice_id, patient_id) REFERENCES patients(practice_id, id)
);

CREATE TABLE IF NOT EXISTS soap_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  practice_id uuid NOT NULL,
  patient_id uuid NOT NULL,
  care_date date NOT NULL,
  assessment_id uuid,
  session_id uuid,
  reassessment_id uuid,
  subjective text NOT NULL DEFAULT '',
  objective text NOT NULL DEFAULT '',
  assessment text NOT NULL DEFAULT '',
  plan text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'signed')),
  author_id text NOT NULL,
  signed_at timestamptz,
  signed_by text,
  version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (practice_id, id),
  FOREIGN KEY (practice_id, patient_id) REFERENCES patients(practice_id, id),
  FOREIGN KEY (practice_id, patient_id, assessment_id) REFERENCES assessments(practice_id, patient_id, id),
  FOREIGN KEY (practice_id, patient_id, session_id) REFERENCES treatment_sessions(practice_id, patient_id, id),
  FOREIGN KEY (practice_id, patient_id, reassessment_id) REFERENCES reassessments(practice_id, patient_id, id)
);

CREATE TABLE IF NOT EXISTS exercise_programmes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  practice_id uuid NOT NULL,
  patient_id uuid NOT NULL,
  name text NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'retired')),
  author_id text NOT NULL,
  version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (practice_id, id),
  UNIQUE (practice_id, patient_id, id),
  FOREIGN KEY (practice_id, patient_id) REFERENCES patients(practice_id, id)
);

CREATE TABLE IF NOT EXISTS programme_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  practice_id uuid NOT NULL,
  programme_id uuid NOT NULL,
  patient_id uuid NOT NULL,
  version_number integer NOT NULL,
  issue_date date,
  review_date date,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  published_at timestamptz,
  author_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (practice_id, id),
  UNIQUE (programme_id, version_number),
  FOREIGN KEY (practice_id, patient_id, programme_id) REFERENCES exercise_programmes(practice_id, patient_id, id)
);

CREATE TABLE IF NOT EXISTS programme_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  practice_id uuid NOT NULL,
  version_id uuid NOT NULL,
  sort_order integer NOT NULL DEFAULT 0,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  sets_reps text NOT NULL DEFAULT '',
  frequency text NOT NULL DEFAULT '',
  resistance text NOT NULL DEFAULT '',
  instructions text NOT NULL DEFAULT '',
  precautions text NOT NULL DEFAULT '',
  FOREIGN KEY (practice_id, version_id) REFERENCES programme_versions(practice_id, id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS discharges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  practice_id uuid NOT NULL,
  patient_id uuid NOT NULL,
  care_date date NOT NULL,
  status text NOT NULL DEFAULT 'completed',
  goal_outcomes text NOT NULL DEFAULT '',
  recommendations text NOT NULL DEFAULT '',
  follow_up text NOT NULL DEFAULT '',
  record_status text NOT NULL DEFAULT 'signed',
  reopened_at timestamptz,
  reopen_reason text,
  author_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (practice_id, id),
  FOREIGN KEY (practice_id, patient_id) REFERENCES patients(practice_id, id)
);

CREATE TABLE IF NOT EXISTS appointments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  practice_id uuid NOT NULL,
  patient_id uuid NOT NULL,
  practitioner_id text,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  type text NOT NULL DEFAULT 'treatment',
  status text NOT NULL DEFAULT 'booked' CHECK (status IN ('booked', 'attended', 'cancelled', 'did_not_attend', 'draft')),
  reason text NOT NULL DEFAULT '',
  notes text NOT NULL DEFAULT '',
  overlap_override boolean NOT NULL DEFAULT false,
  created_by text NOT NULL,
  version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (practice_id, id),
  FOREIGN KEY (practice_id, patient_id) REFERENCES patients(practice_id, id),
  CHECK (ends_at > starts_at)
);

CREATE TABLE IF NOT EXISTS appointment_status_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  practice_id uuid NOT NULL,
  appointment_id uuid NOT NULL,
  from_status text,
  to_status text NOT NULL,
  actor_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (practice_id, appointment_id) REFERENCES appointments(practice_id, id)
);

CREATE TABLE IF NOT EXISTS invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  practice_id uuid NOT NULL,
  patient_id uuid NOT NULL,
  number text NOT NULL,
  invoice_date date NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'issued', 'void')),
  issued_snapshot jsonb,
  version integer NOT NULL DEFAULT 1,
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (practice_id, id),
  UNIQUE (practice_id, patient_id, id),
  UNIQUE (practice_id, number),
  FOREIGN KEY (practice_id, patient_id) REFERENCES patients(practice_id, id)
);

CREATE TABLE IF NOT EXISTS invoice_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  practice_id uuid NOT NULL,
  invoice_id uuid NOT NULL,
  patient_id uuid NOT NULL,
  description text NOT NULL,
  service_date date NOT NULL,
  amount_cents integer NOT NULL CHECK (amount_cents >= 0),
  treatment_session_id uuid,
  UNIQUE (practice_id, id),
  FOREIGN KEY (practice_id, patient_id, invoice_id) REFERENCES invoices(practice_id, patient_id, id) ON DELETE CASCADE,
  FOREIGN KEY (practice_id, patient_id, treatment_session_id) REFERENCES treatment_sessions(practice_id, patient_id, id)
);

CREATE TABLE IF NOT EXISTS payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  practice_id uuid NOT NULL,
  invoice_id uuid NOT NULL,
  patient_id uuid NOT NULL,
  amount_cents integer NOT NULL CHECK (amount_cents > 0),
  payer_type text NOT NULL CHECK (payer_type IN ('patient', 'medical_aid')),
  method text NOT NULL,
  paid_on date NOT NULL,
  reference text NOT NULL DEFAULT '',
  idempotency_key text NOT NULL,
  reversed_at timestamptz,
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (practice_id, id),
  UNIQUE (practice_id, idempotency_key),
  FOREIGN KEY (practice_id, patient_id, invoice_id) REFERENCES invoices(practice_id, patient_id, id)
);

CREATE TABLE IF NOT EXISTS payment_reversals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  practice_id uuid NOT NULL,
  payment_id uuid NOT NULL,
  reason text NOT NULL,
  actor_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (practice_id, payment_id) REFERENCES payments(practice_id, id)
);

CREATE TABLE IF NOT EXISTS claims (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  practice_id uuid NOT NULL,
  invoice_id uuid NOT NULL,
  patient_id uuid NOT NULL,
  reference text NOT NULL,
  status text NOT NULL DEFAULT 'not_submitted' CHECK (status IN ('not_submitted', 'submitted', 'pending', 'paid', 'rejected', 'partially_paid')),
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (practice_id, id),
  FOREIGN KEY (practice_id, patient_id, invoice_id) REFERENCES invoices(practice_id, patient_id, id)
);

CREATE TABLE IF NOT EXISTS claim_status_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  practice_id uuid NOT NULL,
  claim_id uuid NOT NULL,
  from_status text,
  to_status text NOT NULL,
  note text NOT NULL DEFAULT '',
  actor_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (practice_id, claim_id) REFERENCES claims(practice_id, id)
);

CREATE TABLE IF NOT EXISTS claim_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  practice_id uuid NOT NULL,
  claim_id uuid NOT NULL,
  invoice_line_id uuid NOT NULL,
  FOREIGN KEY (practice_id, claim_id) REFERENCES claims(practice_id, id),
  FOREIGN KEY (practice_id, invoice_line_id) REFERENCES invoice_lines(practice_id, id)
);

CREATE TABLE IF NOT EXISTS progress_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  practice_id uuid NOT NULL,
  patient_id uuid NOT NULL,
  period_start date NOT NULL,
  period_end date NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'issued')),
  baseline text NOT NULL DEFAULT '',
  treatment text NOT NULL DEFAULT '',
  findings text NOT NULL DEFAULT '',
  progress text NOT NULL DEFAULT '',
  recommendations text NOT NULL DEFAULT '',
  clinician_name text NOT NULL DEFAULT '',
  pdf_path text,
  author_id text NOT NULL,
  issued_at timestamptz,
  version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (practice_id, id),
  FOREIGN KEY (practice_id, patient_id) REFERENCES patients(practice_id, id)
);

CREATE OR REPLACE FUNCTION app_practice_id() RETURNS uuid
LANGUAGE sql STABLE AS $$
  SELECT NULLIF(current_setting('app.practice_id', true), '')::uuid
$$;

CREATE OR REPLACE FUNCTION app_user_id() RETURNS text
LANGUAGE sql STABLE AS $$
  SELECT NULLIF(current_setting('app.user_id', true), '')
$$;

CREATE OR REPLACE FUNCTION app_is_operator() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM platform_operators WHERE user_id = app_user_id()
  )
$$;

DO $$
DECLARE
  tenant_table text;
BEGIN
  FOREACH tenant_table IN ARRAY ARRAY[
    'practice_settings', 'roles', 'role_grants', 'memberships', 'invitations',
    'patients', 'medical_histories', 'attachments', 'assessments', 'clinical_amendments',
    'reassessments', 'treatment_sessions', 'soap_notes', 'exercise_programmes',
    'programme_versions', 'programme_items', 'discharges', 'appointments',
    'appointment_status_history', 'invoices', 'invoice_lines', 'payments',
    'payment_reversals', 'claims', 'claim_status_history', 'claim_lines', 'progress_reports'
  ]
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tenant_table);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', tenant_table);
  END LOOP;
END $$;

ALTER TABLE practices ENABLE ROW LEVEL SECURITY;
ALTER TABLE practices FORCE ROW LEVEL SECURITY;
ALTER TABLE audit_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_events FORCE ROW LEVEL SECURITY;
ALTER TABLE platform_operators ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS practices_select ON practices;
CREATE POLICY practices_select ON practices FOR SELECT USING (
  id = app_practice_id()
  OR app_is_operator()
  OR EXISTS (
    SELECT 1 FROM memberships m
    WHERE m.practice_id = practices.id AND m.user_id = app_user_id()
  )
);
DROP POLICY IF EXISTS practices_write ON practices;
CREATE POLICY practices_write ON practices FOR INSERT WITH CHECK (app_is_operator());
DROP POLICY IF EXISTS practices_update ON practices;
CREATE POLICY practices_update ON practices FOR UPDATE USING (id = app_practice_id() OR app_is_operator());

DROP POLICY IF EXISTS operators_self ON platform_operators;
CREATE POLICY operators_self ON platform_operators FOR SELECT USING (user_id = app_user_id() OR app_is_operator());

DROP POLICY IF EXISTS memberships_access ON memberships;
CREATE POLICY memberships_access ON memberships FOR ALL USING (
  user_id = app_user_id() OR practice_id = app_practice_id() OR app_is_operator()
) WITH CHECK (
  practice_id = app_practice_id() OR app_is_operator()
);

DROP POLICY IF EXISTS audit_select ON audit_events;
CREATE POLICY audit_select ON audit_events FOR SELECT USING (
  practice_id = app_practice_id() OR (practice_id IS NULL AND app_is_operator())
);
DROP POLICY IF EXISTS audit_insert ON audit_events;
CREATE POLICY audit_insert ON audit_events FOR INSERT WITH CHECK (
  practice_id = app_practice_id() OR app_is_operator() OR practice_id IS NULL
);

DO $$
DECLARE
  tenant_table text;
BEGIN
  FOREACH tenant_table IN ARRAY ARRAY[
    'practice_settings', 'roles', 'role_grants', 'invitations',
    'patients', 'medical_histories', 'attachments', 'assessments', 'clinical_amendments',
    'reassessments', 'treatment_sessions', 'soap_notes', 'exercise_programmes',
    'programme_versions', 'programme_items', 'discharges', 'appointments',
    'appointment_status_history', 'invoices', 'invoice_lines', 'payments',
    'payment_reversals', 'claims', 'claim_status_history', 'claim_lines', 'progress_reports'
  ]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I', tenant_table || '_tenant', tenant_table);
    EXECUTE format(
      'CREATE POLICY %I ON %I FOR ALL USING (practice_id = app_practice_id()) WITH CHECK (practice_id = app_practice_id())',
      tenant_table || '_tenant',
      tenant_table
    );
  END LOOP;
END $$;

-- Roles must be readable while resolving a membership before tenant context is set.
DROP POLICY IF EXISTS roles_tenant ON roles;
CREATE POLICY roles_tenant ON roles FOR ALL USING (
  practice_id = app_practice_id()
  OR EXISTS (
    SELECT 1 FROM memberships m
    WHERE m.role_id = roles.id AND m.user_id = app_user_id()
  )
  OR app_is_operator()
) WITH CHECK (practice_id = app_practice_id() OR app_is_operator());

DROP POLICY IF EXISTS role_grants_tenant ON role_grants;
CREATE POLICY role_grants_tenant ON role_grants FOR ALL USING (
  practice_id = app_practice_id()
  OR EXISTS (
    SELECT 1 FROM memberships m
    WHERE m.role_id = role_grants.role_id AND m.user_id = app_user_id()
  )
) WITH CHECK (practice_id = app_practice_id() OR app_is_operator());

DROP POLICY IF EXISTS practice_settings_tenant ON practice_settings;
CREATE POLICY practice_settings_tenant ON practice_settings FOR ALL USING (
  practice_id = app_practice_id() OR app_is_operator()
) WITH CHECK (practice_id = app_practice_id() OR app_is_operator());

DROP POLICY IF EXISTS invitations_tenant ON invitations;
CREATE POLICY invitations_tenant ON invitations FOR ALL USING (
  practice_id = app_practice_id() OR app_is_operator()
) WITH CHECK (practice_id = app_practice_id() OR app_is_operator());

CREATE TABLE IF NOT EXISTS schema_migrations (
  id text PRIMARY KEY,
  applied_at timestamptz NOT NULL DEFAULT now()
);
