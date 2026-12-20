-- Claim the automatic catalogue lookup once, even if the provider refuses it.
ALTER TABLE cadology.control ADD COLUMN leiden_attempted boolean NOT NULL DEFAULT false;

-- The importer may register one verified Leiden location, never edit existing rinks.
CREATE UNIQUE INDEX one_leiden ON cadology.rink(city) WHERE city='Leiden';
CREATE FUNCTION cadology.register_leiden(source_id integer) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog AS $$
  INSERT INTO cadology.rink(id,speedhive_id,name,city,country,timezone,track_length_m,enabled)
  SELECT source_id,source_id,'IJshal De Vliet','Leiden','NL','Europe/Amsterdam',250,true
  WHERE source_id > 0 AND source_id <> 2822;
$$;
REVOKE ALL ON FUNCTION cadology.register_leiden(integer) FROM PUBLIC;
DO $$
BEGIN
 IF EXISTS (SELECT FROM pg_roles WHERE rolname='cadology_sync') THEN
   GRANT EXECUTE ON FUNCTION cadology.register_leiden(integer) TO cadology_sync;
 END IF;
END $$;
