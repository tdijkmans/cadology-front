import { leaderboard } from './standings.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { run, recalculate, boardName } from './jobs/sync.ts';
import { UpstreamError, measurements } from './speedhive.ts';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { identify, type Query } from './db.ts';

const now = new Date('2026-12-17T15:00Z');
const sleep = async () => {};
const ride = (id: number, chipCode: string, startTime: string) => ({
  id,
  chipCode,
  startTime,
  endTime: startTime,
});
const items = [
  ride(5, 'B', '2026-12-17T10:00Z'),
  ride(4, 'A', '2026-12-16T08:00Z'),
  ride(3, 'C', '2026-12-15T10:00Z'),
  ride(2, 'A', '2026-12-13T23:10Z'),
  ride(1, 'B', '2026-12-13T22:59Z'),
];
const list = (
  activities: (ReturnType<typeof ride> & {
    chipLabel?: string | null;
  })[] = items,
) => ({
  activities,
  location: { id: 2822, trackLength: 400 },
  activityCount: activities.length,
});
let laps = 2;
async function get(path: string) {
  if (path.includes('/locations/')) return list();
  const n = path.includes('/5/') ? 4 : laps;
  return {
    stats: { lapCount: n, totalTrainingTime: '01:05.001' },
    sessions: [
      {
        laps: Array.from({ length: n }, (_, i) => ({
          nr: i + 1,
          duration: path.includes('/3/') ? '32.001' : '34.500',
          status: 'OK',
          dateTimeStart: path.includes('/99')
            ? '2026-03-29T22:00Z'
            : '2026-12-17T10:00Z',
        })),
      },
    ],
  };
}
test('Haarlem PostgreSQL pilot', async (t) => {
  const pg = new PGlite({ extensions: { pgcrypto } });
  t.after(() => pg.close());
  const db: Query = async (s, p) =>
    (await pg.query(s, p)).rows as Record<string, any>[];
  const bootstrap = readFileSync(
    new URL('../database/migrations/000_identity.sql', import.meta.url),
    'utf8',
  );
  const sql = readFileSync(
    new URL('../database/migrations/001_cadology.sql', import.meta.url),
    'utf8',
  );
  const names = readFileSync(
    new URL('../database/migrations/002_board_names.sql', import.meta.url),
    'utf8',
  );
  const integrity = readFileSync(
    new URL('../database/migrations/003_import_integrity.sql', import.meta.url),
    'utf8',
  );
  await pg.exec(
    'CREATE ROLE cadology_reader;CREATE ROLE cadology_sync;BEGIN;' +
      bootstrap +
      sql +
      names +
      integrity +
      names +
      integrity +
      'COMMIT;',
  );
  await t.test(
    'both roles can match riders without reading the key, redeployment preserves identity',
    async () => {
      const before = await identify(db, ['example', 'other']);
      assert.notEqual(before[0], before[1]);
      await pg.exec(bootstrap);
      for (const role of ['cadology_reader', 'cadology_sync']) {
        await db('SET ROLE ' + role);
        await assert.rejects(
          db('SELECT material FROM cadology_private.identity_key'),
          /permission denied/,
        );
        await assert.rejects(
          db('UPDATE cadology_private.identity_key SET material=material'),
          /permission denied/,
        );
        assert.deepEqual(await identify(db, [' Example ', 'OTHER']), before);
        await db('RESET ROLE');
      }
      await db('BEGIN');
      await db('DELETE FROM cadology_private.identity_key');
      await assert.rejects(pg.exec(bootstrap), /Missing Cadology key/);
      await db('ROLLBACK');
    },
  );
  const options = { db, get, now, sleep };
  await t.test('checkpoint, resume and unchanged sessions', async () => {
    assert.equal((await run({ ...options, limit: 2 })).requests, 2);
    assert.equal((await run(options)).requests, 5);
    assert.equal((await run(options)).requests, 1);
    assert.equal((await db('select * from cadology.published')).length, 5);
    assert.equal(await recalculate(db), 0);
  });
  await t.test(
    'board labels refresh on discovery without refetching laps',
    async () => {
      assert.equal(boardName('AA-12345', 'AA-12345'), null);
      assert.equal(boardName('🚲 aa 12345 🚲', 'AA-12345'), '🚲 aa 12345 🚲');
      assert.equal(boardName('  ', 'AA-12345'), null);
      assert.equal(boardName('BB-54321', 'AA-12345'), 'BB-54321');
      assert.equal(boardName(undefined, ' AA-12345 '), null);
      assert.equal(boardName('❄️Komeet🚀', 'AA-12345'), '❄️Komeet🚀');
      const chosen = 'e\u0301  IJSSS ' + '🚀'.repeat(70);
      assert.equal(boardName('  ' + chosen + '  ', 'AA-12345'), chosen);
      assert.equal(boardName(null, 'bad/code'), null);
      assert.equal(boardName(null, ''), null);
      await db('BEGIN');
      try {
        const refresh = async (label: string | null) => {
          await db('SET ROLE cadology_sync');
          const result = await run({
            ...options,
            get: async (path: string) => {
              assert.ok(path.startsWith('/locations/'));
              return list(
                items.map((x) => ({
                  ...x,
                  name: 'Activity title',
                  chipLabel:
                    x.id === 4
                      ? label
                      : x.id === 5
                        ? '❄️Komeet🚀'
                        : x.id === 3
                          ? x.chipCode
                          : 'Older label',
                })),
              );
            },
          });
          assert.equal(result.requests, 1);
          await db('SET ROLE cadology_reader');
          const board = (await leaderboard(
            db,
            { mine: 'A', date: '2026-12-17' },
            'board',
            now,
          )) as any;
          await db('RESET ROLE');
          return board;
        };
        const first = await refresh('  ❄️Komeet🚀  ');
        assert.equal(first.me.name, '❄️Komeet🚀');
        assert.deepEqual(
          await db(
            'SELECT chip_code,board_name FROM cadology.activity WHERE speedhive_id=4',
          ),
          [{ chip_code: 'A', board_name: '❄️Komeet🚀' }],
        );
        assert.equal(JSON.stringify(first).includes('chip_code'), false);
        assert.equal(
          first.rows.filter((r: any) => r.name === '❄️Komeet🚀').length,
          2,
        );
        assert.equal(first.rows.filter((r: any) => r.name === 'C').length, 1);
        assert.equal((await refresh('Schaatser')).me.name, 'Schaatser');
        assert.equal((await refresh(null)).me.name, 'A');
        assert.deepEqual(
          await db(
            'SELECT chip_code,board_name FROM cadology.activity WHERE speedhive_id=4',
          ),
          [{ chip_code: 'A', board_name: null }],
        );
        assert.equal((await refresh('Terug')).me.name, 'Terug');
        await db(
          "update cadology.activity set status='hidden' where speedhive_id=4",
        );
        assert.equal(
          (
            await db(
              "select * from cadology.board_names where board_name in ('Older label','Terug')",
            )
          ).length,
          0,
        );
      } finally {
        await db('ROLLBACK');
      }
    },
  );
  await t.test(
    'repair beyond first page with no discovery, new details or identity guessing',
    async () => {
      await db('BEGIN');
      try {
        await db(
          'update cadology.activity set chip_code=null where speedhive_id in (1,2)',
        );
        await db('update cadology.sync_state set repair_offset=0');
        await db('SET ROLE cadology_sync');
        const page = async (path: string) => {
          assert.ok(path.startsWith('/locations/'));
          const offset = Number(
            new URL(path, 'https://example.org').searchParams.get('offset'),
          );
          const head = items.slice(0, 3);
          return {
            ...list(
              offset === 0
                ? head
                : [
                    { ...items[3], chipLabel: 'Test' },
                    { ...items[4], chipCode: 'Other' },
                    ride(99, 'Q', '2026-01-01T10:00Z'),
                  ],
            ),
            activityCount: 10,
          };
        };
        assert.equal((await run({ ...options, get: page })).requests, 2);
        assert.deepEqual(
          await db(
            'select chip_code,board_name from cadology.activity where speedhive_id=2',
          ),
          [{ chip_code: 'A', board_name: 'Test' }],
        );
        assert.equal(
          (
            await db(
              'select chip_code from cadology.activity where speedhive_id=1',
            )
          )[0].chip_code,
          null,
        );
        assert.equal((await db('select * from cadology.activity')).length, 5);
        assert.deepEqual(
          await db('select page_offset,repair_offset from cadology.sync_state'),
          [{ page_offset: 1, repair_offset: 2 }],
        );
      } finally {
        await db('ROLLBACK');
      }
    },
  );
  await t.test(
    'incomplete lap sets never publish and retry without replacing old measurements',
    async () => {
      const bad = await get('/5/');
      assert.ok('stats' in bad);
      bad.stats.lapCount = 50;
      assert.throws(() => measurements(bad, now), /Incomplete/);
      bad.stats.lapCount = 4;
      bad.sessions[0].laps[0].duration = 'invalid';
      assert.throws(() => measurements(bad, now), /Incomplete/);
      await db('BEGIN');
      try {
        await db(
          "update cadology.activity set status='pending' where speedhive_id=5",
        );
        const source = async (path: string) =>
          path.includes('/5/') ? bad : get(path);
        for (let i = 1; i <= 4; i++) {
          await db('update cadology.activity set due=$1 where speedhive_id=5', [
            now.toISOString(),
          ]);
          assert.equal((await run({ ...options, get: source })).incomplete, 1);
          assert.equal(
            (
              await db(
                'select status from cadology.activity where speedhive_id=5',
              )
            )[0].status,
            i === 4 ? 'failed' : 'retry',
          );
        }
        assert.equal((await db('select * from cadology.published')).length, 4);
        assert.equal(
          (await db('select * from cadology.activity_measurements')).length,
          5,
        );
        await db(
          "update cadology.activity set status='retry',due=$1 where speedhive_id=5",
          [now.toISOString()],
        );
        await run(options);
        assert.equal((await db('select * from cadology.published')).length, 5);
        await db('update cadology.activity_measurements set source_count=99');
        await pg.exec(integrity);
        assert.equal(
          (await db("select * from cadology.activity where status='retry'"))
            .length,
          5,
        );
      } finally {
        await db('ROLLBACK');
      }
    },
  );
  await t.test(
    'backpressure keeps history cursor and drains work before resuming',
    async () => {
      await db('BEGIN');
      try {
        await db(
          `insert into cadology.activity(speedhive_id,rink_id,skater_hash,started_at,track_length_m,status,due)
        select n,2822,'test', '2026-12-01',400,'pending',$1 from generate_series(500,905) n`,
          [now.toISOString()],
        );
        await db(
          'update cadology.sync_state set page_offset=90,complete=false',
        );
        const calls: string[] = [];
        const source = async (path: string) => {
          calls.push(path);
          if (!path.startsWith('/locations/')) return get(path);
          if (path.includes('year=2025')) return list([]);
          return { ...list(), activityCount: 200 };
        };
        const result = await run({
          ...options,
          get: source,
          limit: 8,
          backfill: true,
        });
        assert.equal(result.throttled, true);
        assert.equal(
          calls.filter((p) => p.startsWith('/locations/')).length,
          1,
        );
        assert.equal(
          (await db('select page_offset from cadology.sync_state'))[0]
            .page_offset,
          90,
        );
        await run({ ...options, get: source, limit: 6, backfill: true });
        assert.ok(calls.some((p) => p.includes('offset=90')));
      } finally {
        await db('ROLLBACK');
      }
    },
  );
  // query tests
  await t.test(
    'week, group ranks, ties, DST boundaries, target and daily progression',
    async () => {
      const q = { mine: 'A', date: '2026-12-17' };
      const board = (await leaderboard(db, q, 'board', now)) as any;
      assert.equal(board.start, '2026-12-14');
      assert.equal(board.partial, false);
      assert.deepEqual(
        board.rows.map((r: any) => r.rank),
        [1, 1, 3],
      );
      assert.equal(board.me.score, 4);
      assert.equal(JSON.stringify(board).includes('skater_hash'), false);
      const ask = async (metric: string) =>
        (await leaderboard(
          db,
          { ...q, metric, members: ['C', 'A'] },
          'board',
          now,
        )) as any;
      assert.equal((await ask('distance')).me.score, 1600);
      assert.equal((await ask('activities')).me.score, 2);
      assert.equal((await ask('days')).me.score, 2);
      assert.equal((await ask('longest')).me.score, 800);
      assert.equal((await ask('fastest')).me.rank, 2);
      assert.equal((await ask('speed')).me.rank, 2);
      const progress = (await leaderboard(db, q, 'progress', now)) as any;
      assert.equal(progress.points.length, 4);
      assert.equal(progress.points.at(-1).rank, 1);
      await assert.rejects(leaderboard(db, { ...q, metric: 'constructor' }));
      await assert.rejects(leaderboard(db, { date: '2026-02-31' }));
    },
  );
  await t.test('corrections and versioned rebuild', async () => {
    items[1].endTime = '2026-12-16T09:00Z';
    laps = 3;
    assert.equal((await run(options)).requests, 2);
    assert.equal(
      (await db('select * from cadology.published where lap_count=3')).length,
      1,
    );
    await db('delete from cadology.activity_statistics');
    assert.equal(await recalculate(db), 5);
    assert.equal((await db('select * from cadology.published')).length, 5);
  });
  await t.test(
    'periods and daylight saving, missing times, re-import and retry delay',
    async () => {
      const status = async (period: string, date: string, until?: string) =>
        leaderboard(db, { date, period, until }, 'status', now) as Promise<any>;
      assert.equal((await status('season', '2026-01-30')).start, '2025-07-01');
      assert.equal((await status('month', '2026-02-20')).end, '2026-02-28');
      assert.equal(
        (await status('custom', '2026-12-01', '2026-12-05')).end,
        '2026-12-05',
      );
      const dst = [
        ride(999, 'DST', '2026-03-29T21:59Z'),
        ride(998, 'DST', '2026-03-29T22:00Z'),
      ];
      const source = async (path: string) =>
        path.startsWith('/locations/') ? list([...items, ...dst]) : get(path);
      await run({
        ...options,
        get: async (path: string) => {
          if (path.includes('/999/')) throw Error('Temporary');
          return source(path);
        },
      });
      assert.equal((await status('day', '2026-03-29')).pending, 1);
      await db(
        "update cadology.activity set due=now()-interval '1 day' where speedhive_id=999",
      );
      await run({ ...options, get: source });
      const result = (await leaderboard(
        db,
        { period: 'day', date: '2026-03-29', mine: 'DST' },
        'board',
        now,
      )) as any;
      assert.equal(result.me.score, 3);
      assert.equal((await status('day', '2026-03-30')).processed, 1);
    },
  );
  await t.test(
    'read role, paging, cursor recovery, target and opt-out',
    async () => {
      const entries = Array.from({ length: 105 }, (_, i) =>
        ride(100 + i, 'N' + i, '2026-12-17T09:00Z'),
      );
      const page = async (path: string) => {
        if (!path.startsWith('/locations/')) return get(path);
        const from = Number(
          new URL(path, 'https://example.org').searchParams.get('offset'),
        );
        return { ...list(entries.slice(from, from + 100)), activityCount: 105 };
      };
      await db('SET ROLE cadology_sync');
      for (let i = 0; i < 3; i++) await run({ ...options, get: page });
      assert.equal(
        (
          await db(
            'select * from cadology.activity where speedhive_id between 100 and 204',
          )
        ).length,
        100,
      );
      await run({ ...options, get: page, reconcile: true });
      assert.equal(
        (
          await db(
            'select * from cadology.activity where speedhive_id between 100 and 204',
          )
        ).length,
        105,
      );
      await db('RESET ROLE');
      await db('SET ROLE cadology_reader');
      await assert.rejects(db('select * from cadology.activity_measurements'));
      await assert.rejects(db('select chip_code from cadology.activity'));
      const result = (await leaderboard(
        db,
        { date: '2026-12-17', period: 'day', page: 2, mine: 'B' },
        'board',
        now,
      )) as any;
      assert.equal(result.rows.length, 50);
      assert.equal(result.me.rank, 1);
      assert.equal(result.rows[0].pos, 51);
      await db('RESET ROLE');
      await db(
        'INSERT INTO cadology.exclusion SELECT skater_hash FROM cadology.activity WHERE speedhive_id=5',
      );
      const excluded = (await leaderboard(
        db,
        { date: '2026-12-17', period: 'day', mine: 'B' },
        'board',
        now,
      )) as any;
      assert.equal(excluded.me, null);
    },
  );
  await t.test(
    'separate session denials, consecutive cooldown across runs and hard stops',
    async () => {
      await db('BEGIN');
      try {
        await db("update cadology.activity set status='hidden'");
        const entries = Array.from({ length: 10 }, (_, i) =>
          ride(1000 + i, 'T' + i, '2026-12-17T09:00Z'),
        );
        let n = 0;
        const source = async (path: string) => {
          if (path.startsWith('/locations/')) return list(entries);
          n++;
          if (n === 2 || n === 4 || n === 10) return get(path);
          throw new UpstreamError(401, null);
        };
        const first = await run({ ...options, get: source, limit: 7 });
        assert.equal(first.denied, 4);
        assert.equal(
          (await db('select consecutive_denials from cadology.control'))[0]
            .consecutive_denials,
          2,
        );
        await assert.rejects(
          run({ ...options, get: source }),
          /consecutive 401/,
        );
        assert.equal(n, 9);
        assert.equal((await run({ ...options, get: source })).requests, 0);
        assert.equal(
          (await db('select blocked from cadology.control'))[0].blocked,
          false,
        );
        await db('update cadology.control set resume_at=null');
        await run({ ...options, get: source });
        assert.equal(n, 10);
        assert.equal(
          (await db('select consecutive_denials from cadology.control'))[0]
            .consecutive_denials,
          0,
        );
        await assert.rejects(
          run({
            ...options,
            get: async () => {
              throw new UpstreamError(401, null);
            },
          }),
          /401 .*list/,
        );
        await assert.rejects(run(options), /manual review/);
      } finally {
        await db('ROLLBACK');
      }
    },
  );
  await t.test(
    'explicit access restrictions still stop the entire importer',
    async () => {
      for (const [status, after] of [
        [401, '120'],
        [403, null],
      ] as const) {
        await db('BEGIN');
        try {
          await db(
            "update cadology.activity set status='pending',due=$1 where speedhive_id=100",
            [now.toISOString()],
          );
          await assert.rejects(
            run({
              ...options,
              get: async (path) => {
                if (path.startsWith('/locations/'))
                  return list([ride(100, 'N0', '2026-12-17T09:00Z')]);
                throw new UpstreamError(status, after);
              },
            }),
            /Provider paused/,
          );
          assert.equal(
            (await db('select blocked from cadology.control'))[0].blocked,
            true,
          );
        } finally {
          await db('ROLLBACK');
        }
      }
    },
  );
  await t.test('provider cooldown and daily cap', async () => {
    await assert.rejects(
      run({
        ...options,
        get: async () => {
          throw new UpstreamError(429, '3600');
        },
      }),
      /paused/,
    );
    assert.equal((await run(options)).requests, 0);
    await db('update cadology.control set used=4800,resume_at=null');
    assert.equal((await run(options)).requests, 0);
  });
});
