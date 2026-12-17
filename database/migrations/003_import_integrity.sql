-- Only years that already exist need the one-off metadata scan.
ALTER TABLE cadology.activity ADD COLUMN IF NOT EXISTS chip_code text;
ALTER TABLE cadology.sync_state ADD COLUMN IF NOT EXISTS repair_offset integer DEFAULT 0;
ALTER TABLE cadology.sync_state ALTER COLUMN repair_offset DROP DEFAULT;
ALTER TABLE cadology.control ADD COLUMN IF NOT EXISTS consecutive_denials integer NOT NULL DEFAULT 0;

-- Keep the reader interface unchanged. Never expose a separate code with a label.
CREATE OR REPLACE VIEW cadology.board_names AS
 SELECT DISTINCT ON (a.rink_id,a.skater_hash) a.rink_id,a.skater_hash,
   CASE WHEN a.status='complete' THEN coalesce(a.board_name,a.chip_code) END AS board_name
 FROM cadology.activity a
 WHERE NOT EXISTS (SELECT FROM cadology.exclusion e WHERE e.skater_hash=a.skater_hash)
 ORDER BY a.rink_id,a.skater_hash,a.started_at DESC,a.speedhive_id DESC;

-- Keep previous measurements for diagnosis, but remove incomplete results
-- from published standings until a valid response replaces them.
UPDATE cadology.activity a SET status='retry', attempts=0, due=now()
WHERE status='complete' AND NOT EXISTS (
 SELECT FROM cadology.activity_measurements m
 JOIN cadology.activity_statistics s ON s.activity_id=m.activity_id
 JOIN cadology.control c ON c.version=s.version
 WHERE m.activity_id=a.id AND m.source_count=s.lap_count
 AND m.source_count=cardinality(m.durations_ms)
 AND array_position(m.durations_ms,NULL) IS NULL AND 0 < ALL(m.durations_ms)
 AND array_position(m.offsets_ms,NULL) IS NULL AND array_position(m.numbers,NULL) IS NULL AND 0 <= ALL(m.numbers)
);
