# Cadology API

Edit `packages/default/Cadology-Serverless/index.js` here. DigitalOcean supplies CORS headers. Adding another Allow-Origin header breaks browser requests.

## Test

From the repository root with Node.js 24, run `node --test functions/cadology.test.mjs`. Tests use simulated Speedhive requests and require no credentials.

The public base URL is the Angular production `apiUrl`. GET / returns service metadata. Append /current/:chipCode or /previous/:chipCode for a season starting July 1 in Amsterdam, or /skater/:chipCode for the latest activity this calendar year. Use ?summary=1 on season requests to omit lap details.

## Production

1. Before merging, compare the code and settings in the DigitalOcean editor with this project and back up any console-only changes. The first deployment replaces the existing function. This configuration assumes no runtime secrets. If the live function uses MYLAPS_API_KEY, configure it through a GitHub secret and the function environment before deploying.
2. Add DIGITALOCEAN_ACCESS_TOKEN as a repository Actions secret with access to the existing namespace (function:admin). Never commit the token.
3. Pull requests run tests only. A push to main touching functions/** runs tests and deploys to the existing Amsterdam namespace. App Platform still manages Angular independently and might rebuild on those pushes.
4. Check the Cadology function workflow and test the dashboard with a known chip. The workflow checks the public service response only. Use Actions → Cadology function → Run workflow on main to retry. Revert a bad change on main to redeploy the previous version. For the first release, keep the editor backup for rollback.

Treat this directory as the source of truth after rollout. Changes made only in the DigitalOcean editor will be overwritten.

## Rink standings

GET /standings/3930 returns the public Leiden season list. The optional query parameter `mine` accepts a chip code to flag the matching row. The function only forwards the rink ID and fixed list options to Vinksite. It omits the chip field from the response. Rows include season rank, public display name (or a placeholder), season laps and today's laps.

This depends on Vinksite's unofficial MeesteRonden feed. Confirm reuse with the provider before a public rollout. Each warm instance caches successful lists for five minutes. The upstream limit is 900 rows and the reported total can exceed the returned set. Daily rankings only cover those rows. No history is persisted. Keep the allowed IDs in index.js in sync with the rink selector in standings.ts.
