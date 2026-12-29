# Cadology API and rink pilots

The Angular app calls a DigitalOcean web function. Personal training endpoints continue to read Speedhive directly. Standings read only PostgreSQL. Jobs run in GitHub Actions. IJsbaan Haarlem (2822, 400 m) is the default rink. IJshal De Vliet (Leiden, 250 m) appears in the full standings after verification. No object storage, separate API server or Prisma deployment is required.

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

1. Test first on an isolated Neon branch. Create two restricted PostgreSQL login roles called cadology_reader and cadology_sync via SQL as the migration owner. Give each a unique password through a secure credential manager. Do not grant owner or neon_superuser membership. The migration grants schema and table permissions if these roles exist. Create both roles before the initial migration. Applied migrations are recorded and skipped on subsequent runs. Use the same database and branch for all three URLs.
2. Configure these GitHub Actions repository secrets. Keep them out of frontend builds, logs and commits.

| Secret                            | Purpose                                                                                                                                                                                                                                                                           |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| MIGRATION_DATABASE_URL            | Direct Neon connection for the schema owner used by psql                                                                                                                                                                                                                          |
| DATABASE_URL                      | Neon connection for cadology_reader, deployed only to the API                                                                                                                                                                                                                     |
| SYNC_DATABASE_URL                 | Neon connection for cadology_sync, available only in the sync job                                                                                                                                                                                                                 |
| DIGITALOCEAN_ACCESS_TOKEN         | DigitalOcean API token for doctl setup                                                                                                                                                                                                                                            |
| DIGITALOCEAN_FUNCTIONS_ACCESS_KEY | In [Functions](https://cloud.digitalocean.com/functions), open cadology-fn-namespace (ams3) → Settings → Access Keys → Create Access Key. Save the full ID and one-time secret together as `dof_v1_<id>:<secret>` without spaces. Rotate before expiry. Keep the API token above. |
| MYLAPS_API_KEY                    | Optional credential for the import if issued by the provider                                                                                                                                                                                                                      |

3. Review the migration and permissions. Merging backend changes into main or manually running Cadology function on main tests, applies each outstanding migration in its own transaction when configured, and deploys the function. To run locally with a direct URL in the environment use `bash database/migrate.sh`. Without database configuration personal routes still work. Standings return 503 when reader credentials are absent.
4. Verify GET /rinks and GET /rinks/2822/status. Verify access rights, permitted collection and reuse, retention, privacy notice and source limits before triggering any import. No real data is fetched during CI.
5. Run IJstijden standings on main with pilot. HAARLEM_SYNC=true remains the master schedule switch for compatibility. Both rinks share one worker and budget.

## Leiden rollout

- The first import after migration 006 with available budget makes one discovery attempt via the existing Speedhive client. It matches one Leiden or De Vliet location of 250 m and verifies its ID, name, length and nonempty activity page before registration. No sample sessions are stored by this probe. Check the Actions log for “Verified Leiden” and GET /rinks. Rink buttons use the returned IDs. The home preview stays on Haarlem.
- A refused or ambiguous catalogue does not repeatedly trigger lookups. Review the warning. If needed, set the Actions variable LEIDEN_LOCATION_ID to the verified numeric Speedhive ID, then run register-leiden on main. This skips only the catalogue step. A refused registration probe without Retry-After leaves the other rink running. Existing provider-wide pauses still apply to normal requests.
- Check several scheduled runs and the per-city byRink entries before enabling LEIDEN_BACKFILL=true. Until then Leiden reads the latest page and live catch-up only. HAARLEM_BACKFILL controls Haarlem separately. Switching off a flag stops fetching more historical pages, including during nightly reconciliation. Already queued work drains normally. The manual backfill action explicitly enables Haarlem for one run and respects the Leiden flag.
- The worker reads both live feeds first. Rinks with fewer queued items get first access to historical pages. Details alternate between rinks within each priority tier (last 48 hours, older, rechecks). An empty queue yields its slots to the other rink. No per-rink request multiplier is applied.

## Jobs and operations

Before any provider call, the importer waits up to three minutes for the migration filenames from its checkout to appear in cadology.applied_migrations. If deployment failed, fix it first. If the schema is newer than the checkout, launch a fresh job on main.

All scheduled and manual jobs share a concurrency group. Do not run a separate local writer at the same time. The scheduler requests four runs per hour, subject to GitHub delays. The shared database cap is 4,800 calls per PostgreSQL day across rinks. Each run reserves before calling the provider, stops after at most 50 requests or about eight minutes, and waits two seconds plus jitter between calls. These limits apply to import jobs. Personal requests have a separate path. They are proposed limits, not provider guarantees.

- scheduled refreshes recent activity pages and prioritises newest pending details. A changed end time queues a refresh after a 15 minute quiet period. Incomplete activities and failed requests make the relevant period provisional.
- backfill adds older pages with overlap. It resumes from per-year offsets. Discovery and detail reads share the same budget. Older pages are deferred above 400 pending/retry rows, reserving room for a page of 100. Live discovery and catch-up can exceed 500 so that recent sessions are not lost. The cursor stays in place while deferred. During backfill more records may be discovered than enriched.
- reconcile also runs during the 02 UTC hour. It walks older pages and rechecks recent completed sessions within remaining capacity. A full pass hides missing activities. A moving source can shift page boundaries and delay corrections. Changes to much older laps with unchanged timestamps require explicitly requeuing their activity.
- A 429 or 503 or repeated upstream errors cause a cooldown. Inspect cadology.control before restarting. A sessions 401 without a cooldown hides the activity indefinitely (due = infinity). Five consecutive denials across jobs pause the importer for 30 minutes. Further denials extend the pause until a valid detail resets the streak. A list 401, a 401 with a positive Retry-After or any 403 blocks imports for manual review. Review provider permissions before clearing blocked. Respect resume_at and test manually with pilot before enabling the schedule. Failed detail records retry up to three times. Investigate failed rows before setting status back to pending, attempts to zero and due to now().
- recalculate rebuilds up to 500 stale or absent rows for the code's calculationVersion using measurements only. Pause imports before deploying a candidate version. Repeat until rebuilt is zero, verify results and use psql --single-transaction -v ON_ERROR_STOP=1 -v candidate=2 -f database/publish.sql with the desired version. The old statistics remain published until the switch. Sync rejects an incompatible version. Roll back by redeploying matching code and publishing the prior version if still current, or rebuild it first.
- For a verified exclusion pause writers. Compute the existing digest as owner using a bound normalized code with `SELECT cadology_private.identify(encode(public.digest(upper(btrim($1::text)), 'sha256'), 'hex'))`. Run database/exclude.sql as the migration owner in one transaction with the verified digest variable. The script blocks reimport and deletes that transponder, cascading to its activities, measurements and statistics. Review retention and backup expiry separately. A supplied code does not prove ownership.

## Transponder migration and recovery

The first run of database/migrate.sh records the legacy bootstrap (000–003) in cadology.schema_migrations and applies 004. Keep previous files intact. Before deploying, ensure legacy identity repair is complete, check that a restorable backup exists and leave historical import off until the updated function and sync are verified. The API and sync must use the matching code version after the schema switch. An invocation spanning the switch may need a retry. If the function deployment fails after migration, redeploy this version.

Migration 004 verifies each old HMAC against its normalized code, migrates existing activities in place and retains their primary keys. Unresolvable identities, pending exclusions or mismatches abort the transaction. Only hidden rows lacking both an identity and code may remain unlinked. On failure check the older import's missing_codes and repair cursor. Never infer a code from a board name. The old per-activity label columns are replaced by the current name on the transponder.

Inspect queued, failed, missing_codes, incomplete and denied in Actions. Check progress with `SELECT rink_id,year,page_offset,complete FROM cadology.sync_state`. Review retries before enabling backfill. Hidden 401s remain hidden.

## API

GET /current/:chipCode and /previous/:chipCode cover July to June. Append ?summary=1 to omit lap details. GET /skater/:chipCode returns the latest activity from this calendar year.

GET /standings?rinkId=2822&period=week&metric=laps or POST /standings with JSON fields. Use POST for selections so chip codes stay out of query strings. GET /rinks/:id/status accepts the same period filters. POST /standings/progress returns cumulative daily ranks for mine. All rankings are reconstructed from the current statistical version, including retroactive corrections.

- period accepts day, week (Monday), month, season (July), custom. date selects a local day or start. until is inclusive for custom ranges up to 366 days. Future results are clipped to today.
- metric accepts laps, distance, fastest, speed, activities, days, longest. Distance and longest use metres. Fastest uses milliseconds. Top speed uses km/h computed from track length and the fastest timed lap. Version 1 uses the provider lap count and positive measured laps for timing. Active time sums timed laps including any slow laps. Original statuses are retained for further analysis.
- members accepts up to 50 codes and filters before ranking. mine flags the selected transponder. page starts at 1 with 50 rows. Tied scores share a rank. The response includes the selected rider and targets even if they fall outside the page.
- partial flags a missing discovery window, pending or failed records, or stale current data. Times use the rink timezone. Activity start determines the day, even across midnight. A complete window is an estimate based on upstream ordering and availability.

## Transponders and board names

Activity rows reference cadology.transponder by numeric ID. Codes are unique, trimmed and uppercase. Matching for mine and members uses a restricted lookup. A missing code keeps its place in a group without matching any row. The API returns no internal IDs. Public standings display the latest MYLAPS chipLabel or the full code when the label is empty or identical to the code. Codes can be used to retrieve training history. Names are neither unique nor verified.

The newest activity by start time and then Speedhive ID supplies the label across periods and rinks. Reading the same activity again can update or remove a name. Older pages cannot undo that change. While the source activity is hidden or incomplete its display value is withheld.

The HMAC key is retained for existing exclusions. With no exclusions, the normal sync does not call the signing function. When exclusions exist the importer checks codes against them and fails closed on a missing or changed key. The reader never needs it. Include the private schema in encrypted backups, restrict backup access and test restores. Preserve that key when moving branches or databases.

### Public standings filters

POST a literal `search` (up to 100 characters) to match a board-name substring or exact code. Ranks and `participants` refer to the full selection. `found` counts search matches before paging. `around: true` without search returns up to five neighbours on each side of the selected rider, falling back to regular paging if absent. Rows include a stable public `bookmark` for local favorites and a `duplicate` label indicator. A bookmark is a public identifier, not a credential. Use `favorites` instead of `members` for a separate ranking of saved bookmarks plus optional `mine` (50 total). An empty list never selects everyone. Selections, searches and bookmarks are omitted from shared links.
