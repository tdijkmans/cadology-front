import test from 'node:test';
import assert from 'node:assert/strict';
import { awaitMigrations, MigrationPending } from './jobs/readiness.ts';

test('wait for both the readiness view and the last committed migration', async () => {
  let waited = 0;
  await awaitMigrations(
    async (sql) => {
      if (sql.includes('to_regclass')) return [{ ready: waited > 0 }];
      return (waited === 1 ? ['a'] : ['a', 'b']).map((filename) => ({
        filename,
      }));
    },
    ['a', 'b'],
    async (ms) => {
      assert.equal(ms, 15000);
      waited++;
    },
  );
  assert.equal(waited, 2);
});
test('timeout stops before import and a stale checkout cannot run', async () => {
  let waited = 0;
  await assert.rejects(
    awaitMigrations(
      async () => [{ ready: false }],
      ['a'],
      async () => {
        waited++;
      },
    ),
    MigrationPending,
  );
  assert.equal(waited, 12);
  await assert.rejects(
    awaitMigrations(
      async (sql) =>
        sql.includes('to_regclass')
          ? [{ ready: true }]
          : [{ filename: 'a' }, { filename: 'b' }],
      ['a'],
    ),
    /ahead/,
  );
});
