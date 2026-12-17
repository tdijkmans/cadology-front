-- Install once per database. A missing key after initialisation requires a restore.
DO $bootstrap$
DECLARE role_name text;
BEGIN
  CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA public;
  CREATE SCHEMA IF NOT EXISTS cadology_private;
  REVOKE ALL ON SCHEMA cadology_private FROM PUBLIC;
  IF to_regclass('cadology_private.identity_key') IS NULL THEN
    IF to_regclass('cadology.control') IS NOT NULL THEN
      IF EXISTS (SELECT FROM cadology.control WHERE key_check IS NOT NULL)
        OR EXISTS (SELECT FROM cadology.activity) OR EXISTS (SELECT FROM cadology.exclusion) THEN
        RAISE EXCEPTION 'Existing identities detected. Restore the original key before migration.';
      END IF;
    END IF;
    CREATE TABLE cadology_private.identity_key (
      singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
      material bytea NOT NULL CHECK (octet_length(material)=32)
    );
    INSERT INTO cadology_private.identity_key(material) VALUES (public.gen_random_bytes(32));
  END IF;
  IF NOT EXISTS (SELECT FROM cadology_private.identity_key WHERE singleton) THEN
    RAISE EXCEPTION 'Missing Cadology key. Restore from backup.';
  END IF;
  REVOKE ALL ON TABLE cadology_private.identity_key FROM PUBLIC;
  CREATE OR REPLACE FUNCTION cadology_private.identify(fingerprint text)
    RETURNS text LANGUAGE plpgsql STRICT STABLE SECURITY DEFINER
    SET search_path = pg_catalog, pg_temp
    AS $fn$
    DECLARE result text;
    BEGIN
      IF fingerprint !~ '^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'Invalid fingerprint'; END IF;
      SELECT encode(public.hmac(decode(fingerprint,'hex'),material,'sha256'),'hex')
      INTO STRICT result FROM cadology_private.identity_key WHERE singleton;
      RETURN result;
    END;
    $fn$;
  REVOKE ALL ON FUNCTION cadology_private.identify(text) FROM PUBLIC;
  FOR role_name IN SELECT rolname FROM pg_roles WHERE rolname IN ('cadology_reader','cadology_sync') LOOP
    EXECUTE format('REVOKE ALL ON TABLE cadology_private.identity_key FROM %I',role_name);
    EXECUTE format('GRANT USAGE ON SCHEMA cadology_private TO %I',role_name);
    EXECUTE format('GRANT EXECUTE ON FUNCTION cadology_private.identify(text) TO %I',role_name);
  END LOOP;
END
$bootstrap$;
