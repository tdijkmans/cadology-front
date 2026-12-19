import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { leaderboard } from './standings.ts';
import type { Query } from './db.ts';

test('Public standings paginate matches after ranking, including ties on pages 1/2', async (t) => {
  const pg = new PGlite();
  t.after(() => pg.close());
  const db: Query = async (sql, params) =>
    (await pg.query(sql, params)).rows as Record<string, any>[];
  await pg.exec(`
  CREATE SCHEMA cadology;
  CREATE VIEW cadology.rink AS SELECT 2822 id,'Haarlem' name,'Europe/Amsterdam' timezone,true enabled;
  CREATE VIEW cadology.sync_state AS SELECT 2822 rink_id,2026 AS year,now() last_success,true complete,current_date covered_from;
  CREATE VIEW cadology.current_version AS SELECT 1 version;
  CREATE TABLE cadology.published AS SELECT n::bigint transponder_id,2822 rink_id,
    '2026-12-17T14:00Z'::timestamptz started_at,400 track_length_m,
    101-(CASE WHEN n=51 THEN 50 ELSE n END) lap_count,400 distance_m,30000+n fastest_ms,
    'complete' status FROM generate_series(1,60) n;
  CREATE VIEW cadology.coverage AS SELECT * FROM cadology.published;
  CREATE TABLE cadology.board_names AS SELECT transponder_id,CASE WHEN transponder_id=60 THEN 'AA-60'
    WHEN transponder_id in (50,51) THEN 'IJsRaket' ELSE 'Rijder '||transponder_id END board_name FROM cadology.published;
  CREATE FUNCTION cadology.lookup_transponder(code text) RETURNS bigint LANGUAGE SQL AS
    $$ SELECT transponder_id FROM cadology.published WHERE 'AA-'||transponder_id=upper(code) $$;
  `);
  const query = async (q: Record<string, unknown>) =>
    (await leaderboard(
      db,
      { date: '2026-12-17', ...q },
      'board',
      new Date('2026-12-17T15:00Z'),
    )) as any;
  const nearby = await query({ mine: 'AA-51', around: true });
  assert.equal(nearby.me.rank, 50);
  assert.equal(nearby.rows.length, 11);
  assert.equal(nearby.rows[0].pos, 46);
  assert.equal(nearby.rows.at(-1).pos, 56);
  assert.equal(
    nearby.targets.some((r: any) => r.pos === 49),
    true,
  );
  assert.equal((await query({ page: 2 })).rows[0].rank, 50);
  assert.equal(
    (await query({ mine: 'missing', around: true })).rows[0].rank,
    1,
  );
  const hits = await query({ search: 'ijSrAket' });
  assert.equal(hits.found, 2);
  assert.equal(hits.participants, 60);
  assert.equal(hits.rows[0].duplicate, true);
  assert.notEqual(hits.rows[0].bookmark, hits.rows[1].bookmark);
  assert.equal((await query({ search: 'aa-51' })).rows[0].pos, 51);
  assert.equal((await query({ search: '%' })).found, 0);
  assert.equal((await query({ search: 'AA-60' })).rows[0].name, 'AA-60');
  assert.equal((await query({ search: 'rijder', page: 2 })).rows[0].pos, 53);
  await pg.exec(
    "UPDATE cadology.board_names SET board_name='Nieuwe naam' WHERE transponder_id=51",
  );
  const fav = await query({ favorites: [hits.rows[1].bookmark] });
  assert.equal(fav.rows.length, 1);
  assert.equal(fav.rows[0].name, 'Nieuwe naam');
  assert.equal(fav.rows[0].rank, 1);
  assert.equal((await query({ favorites: [] })).rows.length, 0);
  assert.equal((await query({ favorites: ['0'.repeat(32)] })).rows.length, 0);
  assert.equal(
    (await query({ mine: 'AA-1', favorites: [hits.rows[1].bookmark] }))
      .participants,
    2,
  );
  await assert.rejects(
    query({ favorites: Array(51).fill(hits.rows[0].bookmark) }),
  );
  await assert.rejects(query({ search: 'x'.repeat(101) }));
});
