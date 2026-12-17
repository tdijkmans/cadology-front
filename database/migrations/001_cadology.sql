CREATE SCHEMA IF NOT EXISTS cadology;
SET LOCAL search_path = cadology, pg_catalog;
CREATE TABLE IF NOT EXISTS rink (
 id integer PRIMARY KEY, speedhive_id integer UNIQUE NOT NULL, name text NOT NULL,
 city text NOT NULL, country text NOT NULL, timezone text NOT NULL,
 track_length_m integer NOT NULL CHECK (track_length_m > 0), enabled boolean NOT NULL DEFAULT false
);
INSERT INTO rink VALUES (2822,2822,'IJsbaan Haarlem','Haarlem','NL','Europe/Amsterdam',400,true)
 ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS activity (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 speedhive_id bigint UNIQUE NOT NULL, rink_id integer NOT NULL REFERENCES rink,
 skater_hash text NOT NULL, started_at timestamptz NOT NULL, ended_at timestamptz,
 track_length_m integer NOT NULL CHECK(track_length_m>0),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','retry','failed','complete','hidden')),
 attempts int NOT NULL DEFAULT 0, due timestamptz NOT NULL DEFAULT now(),
 seen_at timestamptz NOT NULL DEFAULT now(), synced_at timestamptz
);
CREATE INDEX IF NOT EXISTS by_rink_time ON activity(rink_id,started_at,skater_hash);
CREATE INDEX IF NOT EXISTS queue ON activity(due,started_at DESC) WHERE status IN ('pending','retry');

CREATE TABLE IF NOT EXISTS activity_measurements (
 activity_id bigint PRIMARY KEY REFERENCES activity ON DELETE CASCADE,
 durations_ms integer[] NOT NULL, offsets_ms integer[] NOT NULL, numbers integer[] NOT NULL,
 boundaries integer[] NOT NULL, statuses text[] NOT NULL, source_count integer NOT NULL,
 training_ms integer, format_version integer NOT NULL, checksum text NOT NULL,
 CHECK(cardinality(durations_ms)=cardinality(offsets_ms) AND cardinality(numbers)=cardinality(statuses)
 AND cardinality(numbers)=cardinality(durations_ms))
);
CREATE TABLE IF NOT EXISTS activity_statistics (
 activity_id bigint REFERENCES activity ON DELETE CASCADE,
 version integer NOT NULL, lap_count integer NOT NULL CHECK(lap_count>=0),
 distance_m integer NOT NULL, duration_ms integer, fastest_ms integer, average_ms integer,
 active_ms integer, calculated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(activity_id,version)
);
CREATE TABLE IF NOT EXISTS sync_state (
 rink_id int REFERENCES rink, year int NOT NULL,
 page_offset int NOT NULL DEFAULT 0, last_count int NOT NULL DEFAULT 0,
 covered_from date, cycle_start timestamptz NOT NULL DEFAULT now(),
 last_sync timestamptz, last_success timestamptz, complete boolean NOT NULL DEFAULT false,
 PRIMARY KEY(rink_id,year)
);
CREATE TABLE IF NOT EXISTS control (
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton), version int NOT NULL DEFAULT 1,
 budget_day date, used integer NOT NULL DEFAULT 0, resume_at timestamptz,
 blocked boolean NOT NULL DEFAULT false, key_check text
);
INSERT INTO control(singleton) VALUES(true) ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS exclusion(skater_hash text PRIMARY KEY);
CREATE OR REPLACE VIEW published AS
 SELECT a.rink_id,a.skater_hash,a.started_at,a.track_length_m,s.*
 FROM activity a JOIN activity_statistics s ON s.activity_id=a.id
 JOIN control c ON c.version=s.version
 WHERE a.status='complete' AND s.lap_count>0
 AND NOT EXISTS (SELECT FROM exclusion e WHERE e.skater_hash=a.skater_hash);
CREATE OR REPLACE VIEW coverage AS
 SELECT rink_id,started_at,status FROM activity WHERE status <> 'hidden';
CREATE OR REPLACE VIEW current_version AS SELECT version FROM control;

-- Pre-create these two non-owner roles independently in Neon, with their own passwords.
DO $$
BEGIN
 IF EXISTS (SELECT FROM pg_roles WHERE rolname='cadology_reader') THEN
   GRANT USAGE ON SCHEMA cadology TO cadology_reader;
   GRANT SELECT ON rink,published,coverage,current_version,sync_state TO cadology_reader;
 END IF;
 IF EXISTS (SELECT FROM pg_roles WHERE rolname='cadology_sync') THEN
   GRANT USAGE ON SCHEMA cadology TO cadology_sync;
   GRANT SELECT ON rink,exclusion TO cadology_sync;
   GRANT SELECT,INSERT,UPDATE ON activity,activity_measurements,activity_statistics,sync_state TO cadology_sync;
   GRANT SELECT,UPDATE ON control TO cadology_sync;
   GRANT USAGE ON ALL SEQUENCES IN SCHEMA cadology TO cadology_sync;
 END IF;
END $$;
