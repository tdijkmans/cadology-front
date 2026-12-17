-- Make only the deployment marker visible to the importer.
CREATE VIEW cadology.applied_migrations AS
 SELECT filename FROM cadology.schema_migrations;
DO $$
BEGIN
 IF EXISTS (SELECT FROM pg_roles WHERE rolname='cadology_sync') THEN
   GRANT SELECT ON cadology.applied_migrations TO cadology_sync;
 END IF;
END $$;
