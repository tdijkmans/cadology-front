import { connect } from '../db.ts';
import { run, recalculate } from './sync.ts';
const env = process.env;
const db = connect(env.SYNC_DATABASE_URL!);
const action = process.argv[2] ?? 'scheduled';
try {
  if (action === 'recalculate') {
    console.log({ rebuilt: await recalculate(db) });
  } else {
    const backfill =
      action === 'backfill' ||
      (action === 'scheduled' && env.BACKFILL === 'true');
    const reconcile =
      action === 'reconcile' ||
      (action === 'scheduled' && new Date().getUTCHours() === 2);
    console.log(
      await run({
        db,
        secret: env.SKATER_HMAC_KEY!,
        backfill,
        reconcile,
        limit: action === 'pilot' ? 50 : undefined,
      }),
    );
  }
} catch (error) {
  console.error(
    'Job failed',
    error instanceof Error && error.message.startsWith('Provider paused')
      ? error.message
      : 'Check database, keys and source status',
  );
  process.exitCode = 1;
}
