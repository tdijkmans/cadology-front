import { setTimeout as sleep } from 'node:timers/promises';
import type { Query } from '../db.ts';

export class MigrationPending extends Error {}

// main can already contain the new importer while deployment is testing it.
// The marker and its DDL are committed together by database/migrate.sh.
export async function awaitMigrations(
  db: Query,
  expected: string[],
  wait = (ms: number) => sleep(ms),
) {
  if (!expected.length) throw Error('Empty migration manifest');
  for (let attempt = 0; attempt <= 12; attempt++) {
    const [marker] = await db(
      "SELECT to_regclass('cadology.applied_migrations') IS NOT NULL AS ready",
    );
    if (marker.ready) {
      const rows = await db('SELECT filename FROM cadology.applied_migrations');
      const applied = new Set(rows.map((row) => row.filename));
      if (expected.every((file) => applied.has(file))) {
        if (applied.size !== expected.length)
          throw new MigrationPending(
            'Database is ahead of this run. Start a new run on main.',
          );
        return;
      }
    }
    if (attempt === 12)
      throw new MigrationPending(
        'Database migrations still pending after 3 minutes. Check the Cadology function deployment.',
      );
    if (attempt === 0)
      console.log('Waiting for Cadology database migrations before sync');
    await wait(15000);
  }
}
