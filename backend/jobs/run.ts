import { readdirSync } from 'node:fs';
import { awaitMigrations, MigrationPending } from './readiness.ts';
import { connect } from '../db.ts';
import { run, recalculate } from './sync.ts';
const env = process.env;
const db = connect(env.SYNC_DATABASE_URL!);
const action = process.argv[2] ?? 'scheduled';
try {
  const migrations = readdirSync(
    new URL('../../database/migrations/', import.meta.url),
  )
    .filter((name) => name.endsWith('.sql'))
    .map((name) => 'database/migrations/' + name);
  await awaitMigrations(db, migrations);
  if (action === 'recalculate') {
    console.log({ rebuilt: await recalculate(db) });
  } else {
    const backfill =
      action === 'backfill' ||
      (['scheduled', 'reconcile'].includes(action) && env.BACKFILL === 'true');
    const reconcile =
      action === 'reconcile' ||
      (action === 'scheduled' && new Date().getUTCHours() === 2);
    console.log(
      JSON.stringify(
        await run({
          leiden: {
            retry: action === 'register-leiden',
            selected: env.LEIDEN_LOCATION_ID,
            backfill:
              env.LEIDEN_BACKFILL === 'true' &&
              action !== 'pilot' &&
              action !== 'register-leiden',
          },
          db,
          backfill,
          reconcile,
          limit: action === 'pilot' ? 50 : undefined,
        }),
        null,
        2,
      ),
    );
  }
} catch (error) {
  console.error(
    'Job failed',
    error instanceof MigrationPending ||
      (error instanceof Error && error.message.startsWith('Provider paused'))
      ? error.message
      : 'Check database, keys and source status',
  );
  process.exitCode = 1;
}
