# Cadology API and Haarlem pilot

The Angular app calls a DigitalOcean web function. Personal training endpoints continue to read Speedhive directly. Standings read only PostgreSQL. Jobs run in GitHub Actions. Only IJsbaan Haarlem (2822, 400 m) is enabled. No object storage, separate API server or Prisma deployment is required.

## Local verification

Use Node 24. From the repository root run

```sh
npm ci
npm run lint
npm test -- --watch=false
npm run build
cd backend
npm ci
npm run check
npm test
npm run build
```

Tests use synthetic Speedhive results and an isolated PostgreSQL engine (PGlite). The backend build bundles the TypeScript API and Neon HTTP driver into dist/function. Deploy that project through the Cadology function workflow. Directly uploading the source index.js omits required modules. DigitalOcean handles CORS.

## Configuration

1. Test first on an isolated Neon branch. Create two restricted PostgreSQL login roles called cadology_reader and cadology_sync via SQL as the migration owner. Give each a unique password through a secure credential manager. Do not grant owner or neon_superuser membership. The migration grants schema and table permissions if these roles exist. Run it again if you create them later. Use the same database and branch for all three URLs.
2. Configure these GitHub Actions repository secrets. Keep them out of frontend builds, logs and commits.

| Secret | Purpose |
| --- | --- |
| MIGRATION_DATABASE_URL | Direct Neon connection for the schema owner used by psql |
| DATABASE_URL | Neon connection for cadology_reader, deployed only to the API |
| SYNC_DATABASE_URL | Neon connection for cadology_sync, available only in the sync job |
| DIGITALOCEAN_ACCESS_TOKEN | Existing deployment token |
| MYLAPS_API_KEY | Optional credential for the import if issued by the provider |

3. Review the migration and permissions. Merging backend changes into main or manually running Cadology function on main tests, applies the idempotent migration in a transaction when configured, and deploys the function. To run locally with a direct URL in the environment use `bash database/migrate.sh`. Without database configuration personal routes still work. Standings return 503 when reader credentials are absent.
4. Verify GET /rinks and GET /rinks/2822/status. Verify access rights, permitted collection and reuse, retention, privacy notice and source limits before triggering any import. No real data is fetched during CI.
5. Manually run Haarlem standings on main with pilot. This runs one bounded batch, including discovery of up to 100 activities on the latest page per relevant calendar year. Only enable the repository variable HAARLEM_SYNC=true for ongoing imports after checking the results. HAARLEM_BACKFILL=true additionally walks older pages for the current and previous seasons by calendar year. This can include months before the prior season. Check Actions and Neon usage, including storage, egress and compute. Disable HAARLEM_SYNC to stop scheduled imports. Manual runs still work.

## Jobs and operations

All scheduled and manual jobs share a concurrency group. Do not run a separate local writer at the same time. The scheduler requests four runs per hour, subject to GitHub delays. The shared database cap is 4,800 calls per PostgreSQL day across rinks. Each run reserves before calling the provider, stops after at most 50 requests or about eight minutes, and waits two seconds plus jitter between calls. These limits apply to import jobs. Personal requests have a separate path. They are proposed limits, not provider guarantees.

- scheduled refreshes recent activity pages and prioritises newest pending details. A changed end time queues a refresh after a 15 minute quiet period. Incomplete activities and failed requests make the relevant period provisional.
- backfill adds older pages with overlap. It resumes from per-year offsets. Discovery and detail reads share the same budget. Older pages are deferred above 400 pending/retry rows, reserving room for a page of 100. Live discovery and catch-up can exceed 500 so that recent sessions are not lost. The cursor stays in place while deferred. During backfill more records may be discovered than enriched.
- reconcile also runs during the 02 UTC hour. It walks older pages and rechecks recent completed sessions within remaining capacity. A full pass hides missing activities. A moving source can shift page boundaries and delay corrections. Changes to much older laps with unchanged timestamps require explicitly requeuing their activity.
- A 429 or 503 or repeated upstream errors cause a cooldown. Inspect cadology.control before restarting. A sessions 401 without a cooldown hides the activity indefinitely (due = infinity). Five consecutive denials across jobs pause the importer for 30 minutes. Further denials extend the pause until a valid detail resets the streak. A list 401, a 401 with a positive Retry-After or any 403 blocks imports for manual review. Review provider permissions before clearing blocked. Respect resume_at and test manually with pilot before enabling the schedule. Failed detail records retry up to three times. Investigate failed rows before setting status back to pending, attempts to zero and due to now().
- recalculate rebuilds up to 500 stale or absent rows for the code's calculationVersion using measurements only. Pause imports before deploying a candidate version. Repeat until rebuilt is zero, verify results and use psql --single-transaction -v ON_ERROR_STOP=1 -v candidate=2 -f database/publish.sql with the desired version. The old statistics remain published until the switch. Sync rejects an incompatible version. Roll back by redeploying matching code and publishing the prior version if still current, or rebuild it first.
- For a verified exclusion pause writers. Compute the HMAC using backend/db.ts identify(db, [code]) in a trusted process with a database connection. Run database/exclude.sql as owner in one transaction with the psql digest variable. The exclusion blocks reimport and activity deletion cascades to measurements and statistics. Review retention and backup expiry separately. Pseudonyms remain personal data. Profiles and friend groups are browser-local. The API matches a supplied code, which does not prove ownership.

## Import checks and recovery

Migration 003 adds chip_code to the restricted activity table. Only the displayed name is available through the reader view. Existing rows initially retain their previous display value. Scheduled discovery refreshes the latest page and fills in older missing codes automatically using at most one extra metadata page per rink per run, even with HAARLEM_BACKFILL=false. This scan matches source ID and HMAC, skips exclusions, never creates activities and never requests session details. A missing source record cannot be reconstructed from its HMAC. Do not copy production codes into logs or issue reports.

Inspect queued, failed, missing_codes (visible records), incomplete and denied in Actions. Check progress with `SELECT rink_id,year,page_offset,repair_offset,complete FROM cadology.sync_state`. A null repair_offset ends that pass. If missing_codes remains positive, check source availability before resetting repair_offset to zero for the affected rink/year. Previously hidden 401s remain hidden. Never clear a denial without confirming access.

The migration requeues previously published activities with missing measurements, mismatched counts or invalid times/numbers. Incomplete responses leave old measurements intact but keep the training out of standings until a valid retry. Repeated failures need review. Wait for successful deployment and inspect the first scheduled runs before enabling historical import.

## API

GET /current/:chipCode and /previous/:chipCode cover July to June. Append ?summary=1 to omit lap details. GET /skater/:chipCode returns the latest activity from this calendar year.

GET /standings?rinkId=2822&period=week&metric=laps or POST /standings with JSON fields. Use POST for selections so chip codes stay out of query strings. GET /rinks/:id/status accepts the same period filters. POST /standings/progress returns cumulative daily ranks for mine. All rankings are reconstructed from the current statistical version, including retroactive corrections.

- period accepts day, week (Monday), month, season (July), custom. date selects a local day or start. until is inclusive for custom ranges up to 366 days. Future results are clipped to today.
- metric accepts laps, distance, fastest, speed, activities, days, longest. Distance and longest use metres. Fastest uses milliseconds. Top speed uses km/h computed from track length and the fastest timed lap. Version 1 uses the provider lap count and positive measured laps for timing. Active time sums timed laps including any slow laps. Original statuses are retained for further analysis.
- members accepts up to 50 codes and filters before ranking. mine flags the selected transponder. page starts at 1 with 50 rows. Tied scores share a rank. The response includes the selected rider and targets even if they fall outside the page.
- partial flags a missing discovery window, pending or failed records, or stale current data. Times use the rink timezone. Activity start determines the day, even across midnight. A complete window is an estimate based on upstream ordering and availability.

## Board names

Migration 002 adds the MYLAPS chipLabel to the activity import. Discovery refreshes names even for processed activities. Existing records gain names when their page is next seen by scheduled discovery, reconciliation or backfill. No per-rider calls are made. Standings use the latest observed activity by start time per rink and transponder across all periods. From migration 003 the import stores the transponder code separately in chip_code. The nullable board_name contains the trimmed MYLAPS label. Missing, blank or exact code labels use NULL and the reader view falls back to the full code. A code can be used to retrieve training history. A latest activity without complete status yields a null name. Previously missing names fill in on rediscovery. Names can identify people and are not unique or verified. Exclusion removes the labels with the activities. Review the privacy notice and reuse permissions before publication.

## Database-managed pseudonyms

Migration 000 creates one random 32-byte HMAC key in cadology_private.identity_key via pgcrypto. The API and importer pass SHA-256 fingerprints of normalised codes as parameters to cadology_private.identify. Neither login can read the key table. The function can match known inputs, so restrict both logins and treat pseudonyms as personal data. A database owner or someone with a complete backup can access the key.

No HMAC configuration in GitHub or DigitalOcean is needed. Include the private schema with the activity data in encrypted backups, restrict backup access and test restores. Preserve this schema when moving branches or databases. Never regenerate the key to fix a failed deployment. The migration stops on a missing row or legacy identities without a key. Restore the matching backup if a key is lost. For any prior deployment with externally keyed identities, plan a separate migration before rollout.
