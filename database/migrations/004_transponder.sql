-- The runner wraps this entire cutover in a transaction. No session data
-- is copied or renumbered. Stop rather than guessing a missing identity.
SET LOCAL search_path = cadology, pg_catalog;
LOCK TABLE activity IN ACCESS EXCLUSIVE MODE;
LOCK TABLE exclusion IN SHARE MODE;

DO $$
BEGIN
 IF EXISTS (
   SELECT FROM activity
   WHERE (chip_code IS NULL AND (skater_hash<>'' OR status<>'hidden'))
      OR (chip_code IS NOT NULL AND (
         upper(btrim(chip_code)) !~ '^[A-Z0-9_-]{1,64}$'
         OR skater_hash<>cadology_private.identify(
           encode(public.digest(upper(btrim(chip_code)),'sha256'),'hex'))))
 ) THEN
   RAISE EXCEPTION 'Missing or inconsistent transponder. Finish identity repair before migration.';
 END IF;
 IF EXISTS (SELECT FROM activity JOIN exclusion USING(skater_hash)) THEN
   RAISE EXCEPTION 'Resolve outstanding exclusions before migration.';
 END IF;
END $$;

-- Fresh databases have no previous sync to initialize this sentinel.
UPDATE control SET key_check=cadology_private.identify(
  encode(public.digest('CADOLOGY:KEY-CHECK','sha256'),'hex'))
 WHERE key_check IS NULL;

CREATE TABLE transponder (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 chip_code text NOT NULL UNIQUE CHECK(chip_code ~ '^[A-Z0-9_-]{1,64}$'),
 board_name text,
 label_started_at timestamptz NOT NULL,
 label_speedhive_id bigint NOT NULL
);
INSERT INTO transponder(chip_code,board_name,label_started_at,label_speedhive_id)
 SELECT DISTINCT ON (upper(btrim(chip_code))) upper(btrim(chip_code)), board_name, started_at,speedhive_id
 FROM activity WHERE chip_code IS NOT NULL
 ORDER BY upper(btrim(chip_code)),started_at DESC,speedhive_id DESC;

ALTER TABLE activity ADD COLUMN transponder_id bigint REFERENCES transponder(id) ON DELETE CASCADE;
UPDATE activity a SET transponder_id=t.id FROM transponder t WHERE t.chip_code=upper(btrim(a.chip_code));
ALTER TABLE activity ADD CONSTRAINT activity_link CHECK (transponder_id IS NOT NULL OR status='hidden');
DO $$
BEGIN
 IF EXISTS (SELECT FROM activity WHERE chip_code IS NOT NULL AND transponder_id IS NULL) THEN
   RAISE EXCEPTION 'Incomplete transponder migration';
 END IF;
END $$;

DROP VIEW board_names, published;
ALTER TABLE activity DROP COLUMN chip_code, DROP COLUMN skater_hash, DROP COLUMN board_name;
ALTER TABLE sync_state DROP COLUMN repair_offset;
CREATE INDEX by_transponder ON activity(transponder_id,started_at DESC);
CREATE INDEX by_rink_time ON activity(rink_id,started_at,transponder_id);

-- Only exclusions use the private key after cutover. Fail closed if there
-- are exclusions and the original key is unavailable or changed.
CREATE FUNCTION cadology_private.excluded(code text) RETURNS boolean
LANGUAGE plpgsql STABLE STRICT SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
BEGIN
 IF NOT EXISTS (SELECT FROM cadology.exclusion) THEN RETURN false; END IF;
 IF EXISTS (SELECT FROM cadology.control WHERE key_check IS NOT NULL
   AND key_check<>cadology_private.identify(encode(public.digest('CADOLOGY:KEY-CHECK'::text,'sha256'),'hex'))) THEN
   RAISE EXCEPTION 'Exclusion key mismatch';
 END IF;
 RETURN EXISTS (SELECT FROM cadology.exclusion WHERE skater_hash=
   cadology_private.identify(encode(public.digest(code,'sha256'),'hex')));
END $$;
REVOKE ALL ON FUNCTION cadology_private.excluded(text) FROM PUBLIC;

-- Unknown codes return NULL. The reader can match submitted codes but cannot
-- select the raw table. Only the public display value is exposed.
CREATE FUNCTION cadology.lookup_transponder(code text) RETURNS bigint
LANGUAGE sql STABLE STRICT SECURITY DEFINER SET search_path=pg_catalog,pg_temp AS $$
 SELECT id FROM cadology.transponder WHERE chip_code=upper(btrim(code))
$$;
REVOKE ALL ON FUNCTION cadology.lookup_transponder(text) FROM PUBLIC;

CREATE VIEW published AS
 SELECT a.rink_id,a.transponder_id,a.started_at,a.track_length_m,s.*
 FROM activity a JOIN activity_statistics s ON s.activity_id=a.id
 JOIN control c ON c.version=s.version
 WHERE a.status='complete' AND s.lap_count>0;
CREATE VIEW board_names AS
 SELECT t.id AS transponder_id,coalesce(t.board_name,t.chip_code) AS board_name
 FROM transponder t JOIN activity a ON a.speedhive_id=t.label_speedhive_id
 AND a.transponder_id=t.id AND a.status='complete';

DO $$
BEGIN
 IF EXISTS (SELECT FROM pg_roles WHERE rolname='cadology_reader') THEN
   REVOKE EXECUTE ON FUNCTION cadology_private.identify(text) FROM cadology_reader;
   GRANT EXECUTE ON FUNCTION cadology.lookup_transponder(text) TO cadology_reader;
   GRANT SELECT ON published,board_names TO cadology_reader;
 END IF;
 IF EXISTS (SELECT FROM pg_roles WHERE rolname='cadology_sync') THEN
   REVOKE EXECUTE ON FUNCTION cadology_private.identify(text) FROM cadology_sync;
   REVOKE SELECT ON exclusion FROM cadology_sync;
   GRANT EXECUTE ON FUNCTION cadology_private.excluded(text) TO cadology_sync;
   GRANT SELECT,INSERT,UPDATE ON transponder TO cadology_sync;
   GRANT USAGE ON SEQUENCE transponder_id_seq TO cadology_sync;
 END IF;
END $$;
