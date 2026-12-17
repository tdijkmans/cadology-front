-- Run as migration owner with a verified HMAC digest. Pause sync first.
-- psql --single-transaction -v ON_ERROR_STOP=1 -v digest=... -f database/exclude.sql
INSERT INTO cadology.exclusion (skater_hash) VALUES (:'digest') ON CONFLICT DO NOTHING;
DELETE FROM cadology.activity WHERE skater_hash=:'digest';
