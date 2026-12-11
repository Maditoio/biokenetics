ALTER TABLE invitations NO FORCE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION lookup_invitation(p_hash text)
RETURNS TABLE (
  id uuid,
  practice_id uuid,
  email text,
  role_id uuid,
  expires_at timestamptz,
  revoked_at timestamptz,
  accepted_at timestamptz
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT i.id, i.practice_id, i.email, i.role_id, i.expires_at, i.revoked_at, i.accepted_at
  FROM invitations i
  WHERE i.token_hash = p_hash
$$;

CREATE OR REPLACE FUNCTION accept_invitation(p_hash text, p_user_id text, p_email text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  invitation invitations%ROWTYPE;
BEGIN
  SELECT * INTO invitation FROM invitations WHERE token_hash = p_hash FOR UPDATE;
  IF invitation.id IS NULL OR invitation.revoked_at IS NOT NULL OR invitation.accepted_at IS NOT NULL OR invitation.expires_at < now() THEN
    RAISE EXCEPTION 'invite_invalid';
  END IF;
  IF lower(invitation.email) <> lower(p_email) THEN
    RAISE EXCEPTION 'invite_invalid';
  END IF;
  PERFORM set_config('app.practice_id', invitation.practice_id::text, true);
  PERFORM set_config('app.user_id', p_user_id, true);
  INSERT INTO memberships (practice_id, user_id, role_id, status)
  VALUES (invitation.practice_id, p_user_id, invitation.role_id, 'active')
  ON CONFLICT (practice_id, user_id) DO UPDATE SET role_id = EXCLUDED.role_id, status = 'active';
  UPDATE invitations SET accepted_at = now() WHERE id = invitation.id;
  RETURN invitation.practice_id;
END;
$$;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'biokinetics_app') THEN
    GRANT EXECUTE ON FUNCTION lookup_invitation(text) TO biokinetics_app;
    GRANT EXECUTE ON FUNCTION accept_invitation(text, text, text) TO biokinetics_app;
  END IF;
END $$;
