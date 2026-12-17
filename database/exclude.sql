-- Run as migration owner with a verified HMAC digest. Pause sync first.
-- psql --single-transaction -v ON_ERROR_STOP=1 -v digest=... -f database/exclude.sql
INSERT INTO cadology.exclusion (skater_hash) VALUES (:'digest') ON CONFLICT DO NOTHING;
-- Deleting the transponder cascades through activities, measurements and statistics.
DELETE FROM cadology.transponder
WHERE cadology_private.excluded(chip_code)
AND cadology_private.identify(encode(public.digest(chip_code,'sha256'),'hex'))=:'digest';
