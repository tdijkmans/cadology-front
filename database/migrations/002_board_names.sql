ALTER TABLE cadology.activity ADD COLUMN IF NOT EXISTS board_name text;
CREATE INDEX IF NOT EXISTS activity_latest_label
  ON cadology.activity (rink_id,skater_hash,started_at DESC,speedhive_id DESC);

-- Resolve the latest activity first, including withdrawals. Never fall back
-- to an earlier label when the newest one is missing or hidden.
CREATE OR REPLACE VIEW cadology.board_names AS
 SELECT DISTINCT ON (a.rink_id,a.skater_hash) a.rink_id,a.skater_hash,
   CASE WHEN a.status='complete' THEN a.board_name END AS board_name
 FROM cadology.activity a
 WHERE NOT EXISTS (SELECT FROM cadology.exclusion e WHERE e.skater_hash=a.skater_hash)
 ORDER BY a.rink_id,a.skater_hash,a.started_at DESC,a.speedhive_id DESC;
DO $$
BEGIN
 IF EXISTS (SELECT FROM pg_roles WHERE rolname='cadology_reader') THEN
   GRANT SELECT ON cadology.board_names TO cadology_reader;
 END IF;
END $$;
