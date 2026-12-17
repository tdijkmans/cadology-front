-- Run with psql --single-transaction -v ON_ERROR_STOP=1 -v candidate=2
-- Pause sync while recalculating. Commit only a fully built version.
SET LOCAL search_path=cadology,pg_catalog;
LOCK TABLE activity,activity_statistics IN SHARE MODE;
SELECT set_config('cadology.candidate', :'candidate',true);
DO $$
DECLARE target integer := current_setting('cadology.candidate')::int;
BEGIN
 IF target<1 OR EXISTS (
   SELECT FROM activity a LEFT JOIN activity_statistics s ON s.activity_id=a.id AND s.version=target
   WHERE a.status='complete' AND (s.activity_id IS NULL OR s.calculated_at<a.synced_at)
 ) THEN RAISE EXCEPTION 'Candidate statistics missing or stale'; END IF;
 UPDATE control SET version=target;
END $$;
