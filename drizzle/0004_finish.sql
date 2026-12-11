ALTER TABLE practice_settings
  ADD COLUMN IF NOT EXISTS whatsapp_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS whatsapp_phone_number_id text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS whatsapp_display_number text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS whatsapp_access_token_encrypted text,
  ADD COLUMN IF NOT EXISTS whatsapp_verify_token_hash text,
  ADD COLUMN IF NOT EXISTS whatsapp_app_secret_encrypted text,
  ADD COLUMN IF NOT EXISTS whatsapp_reminders_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS whatsapp_reminder_hours integer NOT NULL DEFAULT 24,
  ADD COLUMN IF NOT EXISTS booking_open text NOT NULL DEFAULT '08:00',
  ADD COLUMN IF NOT EXISTS booking_close text NOT NULL DEFAULT '17:00',
  ADD COLUMN IF NOT EXISTS booking_slot_minutes integer NOT NULL DEFAULT 45,
  ADD COLUMN IF NOT EXISTS booking_days text NOT NULL DEFAULT '1,2,3,4,5',
  ADD COLUMN IF NOT EXISTS logo_path text;

CREATE TABLE IF NOT EXISTS whatsapp_routes (
  phone_number_id text PRIMARY KEY,
  practice_id uuid NOT NULL UNIQUE REFERENCES practices(id),
  verify_token_hash text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS whatsapp_conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  practice_id uuid NOT NULL REFERENCES practices(id),
  phone text NOT NULL,
  patient_id uuid,
  locale text NOT NULL DEFAULT 'en',
  state text NOT NULL DEFAULT 'menu',
  draft jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (practice_id, phone)
);

CREATE TABLE IF NOT EXISTS whatsapp_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  practice_id uuid NOT NULL REFERENCES practices(id),
  conversation_id uuid REFERENCES whatsapp_conversations(id),
  appointment_id uuid,
  direction text NOT NULL,
  phone text NOT NULL,
  body text NOT NULL,
  status text NOT NULL DEFAULT 'stored',
  provider_message_id text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS whatsapp_messages_provider
  ON whatsapp_messages (practice_id, provider_message_id)
  WHERE provider_message_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS whatsapp_reminders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  practice_id uuid NOT NULL REFERENCES practices(id),
  appointment_id uuid NOT NULL,
  patient_id uuid NOT NULL,
  status text NOT NULL DEFAULT 'queued',
  sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (practice_id, appointment_id)
);

ALTER TABLE whatsapp_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE whatsapp_conversations FORCE ROW LEVEL SECURITY;
ALTER TABLE whatsapp_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE whatsapp_messages FORCE ROW LEVEL SECURITY;
ALTER TABLE whatsapp_reminders ENABLE ROW LEVEL SECURITY;
ALTER TABLE whatsapp_reminders FORCE ROW LEVEL SECURITY;
ALTER TABLE whatsapp_routes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS whatsapp_conversations_tenant ON whatsapp_conversations;
CREATE POLICY whatsapp_conversations_tenant ON whatsapp_conversations
  FOR ALL USING (practice_id = app_practice_id()) WITH CHECK (practice_id = app_practice_id());

DROP POLICY IF EXISTS whatsapp_messages_tenant ON whatsapp_messages;
CREATE POLICY whatsapp_messages_tenant ON whatsapp_messages
  FOR ALL USING (practice_id = app_practice_id()) WITH CHECK (practice_id = app_practice_id());

DROP POLICY IF EXISTS whatsapp_reminders_tenant ON whatsapp_reminders;
CREATE POLICY whatsapp_reminders_tenant ON whatsapp_reminders
  FOR ALL USING (practice_id = app_practice_id()) WITH CHECK (practice_id = app_practice_id());

DROP POLICY IF EXISTS whatsapp_routes_tenant ON whatsapp_routes;
CREATE POLICY whatsapp_routes_tenant ON whatsapp_routes
  FOR ALL USING (practice_id = app_practice_id()) WITH CHECK (practice_id = app_practice_id());

CREATE OR REPLACE FUNCTION lookup_whatsapp_practice(p_phone_number_id text)
RETURNS uuid
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT practice_id FROM whatsapp_routes WHERE phone_number_id = p_phone_number_id
$$;

CREATE OR REPLACE FUNCTION lookup_whatsapp_verify(p_token_hash text)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (SELECT 1 FROM whatsapp_routes WHERE verify_token_hash = p_token_hash)
$$;

CREATE OR REPLACE FUNCTION list_whatsapp_reminder_practices()
RETURNS TABLE (practice_id uuid)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT practice_settings.practice_id
  FROM practice_settings
  WHERE whatsapp_enabled = true AND whatsapp_reminders_enabled = true
$$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'biokinetics_app') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON whatsapp_routes, whatsapp_conversations, whatsapp_messages, whatsapp_reminders TO biokinetics_app;
    GRANT EXECUTE ON FUNCTION lookup_whatsapp_practice(text) TO biokinetics_app;
    GRANT EXECUTE ON FUNCTION lookup_whatsapp_verify(text) TO biokinetics_app;
    GRANT EXECUTE ON FUNCTION list_whatsapp_reminder_practices() TO biokinetics_app;
  END IF;
END $$;
