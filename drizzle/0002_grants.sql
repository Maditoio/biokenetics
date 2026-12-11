DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'biokinetics_app') THEN
    GRANT USAGE ON SCHEMA public TO biokinetics_app;
    GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO biokinetics_app;
    GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO biokinetics_app;
    REVOKE UPDATE, DELETE ON audit_events FROM biokinetics_app;
    REVOKE ALL ON schema_migrations FROM biokinetics_app;
    GRANT EXECUTE ON FUNCTION app_practice_id() TO biokinetics_app;
    GRANT EXECUTE ON FUNCTION app_user_id() TO biokinetics_app;
    GRANT EXECUTE ON FUNCTION app_is_operator() TO biokinetics_app;
  END IF;
END $$;

REVOKE UPDATE, DELETE ON audit_events FROM PUBLIC;
