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

## Haarlem pilot

GET /standings/2822?mine=YOUR_CODE reads a private summary. The optional chip is matched in memory. No rider names or raw chip codes are stored. Treat pseudonymous totals and upstream activity IDs as personal data. Each July starts a new object. Remove expired objects under haarlem/ according to your retention policy.

1. Check permitted automated use, rate limits and data handling with MYLAPS before enabling collection. Use a dedicated private DigitalOcean Space in AMS3 and a key restricted to that bucket. Storage and GitHub Actions can incur charges.
2. Set the GitHub Actions repository secret HAARLEM_STORAGE to a single line of JSON with string fields bucket, accessKeyId and secretAccessKey. Deploy the function via the Cadology function workflow after setting or changing the secret. No storage config means a 503 for standings only.
3. Set the repository variable HAARLEM_SYNC to true and run Haarlem standings on main. The scheduled job runs at minutes 07, 22, 37 and 52 UTC each hour, subject to GitHub scheduling delays. Disable the variable to pause. The client shows the last successful update.
4. Each run reads the newest and at most one older page per calendar year, then up to 120 session details sequentially. The July season is backfilled incrementally. This is a provisional snapshot. A moving source may skip entries, removed sessions persist until a rebuild, and changes with identical end times can go undetected. To rebuild, pause the job, back up and remove the current season object and restart. This resets pseudonyms. Daily totals use the local start date. No rank history is collected.
