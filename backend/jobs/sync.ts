import { createHash } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';
import { type Query, identify } from '../db.ts';
import { fetchSource, measurements, UpstreamError } from '../speedhive.ts';
import {
  calculate,
  calculationVersion,
  type Measurements,
} from '../../shared/measurements.ts';

type Options = {
  db: Query;
  now?: Date;
  get?: typeof fetchSource;
  sleep?: (ms: number) => Promise<void>;
  limit?: number;
  backfill?: boolean;
  reconcile?: boolean;
};
const localDay = (now: Date, timezone: string) =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: timezone }).format(now);

export function boardName(value: unknown, code: string): string | null {
  const label = typeof value === 'string' ? value.trim() : '';
  // MYLAPS also uses the exact transponder code as its default label.
  return label && label !== code.trim() ? label : null;
}

async function discover(
  db: Query,
  rink: Record<string, any>,
  year: number,
  offset: number,
  page: any,
  now: Date,
  checkpoint = true,
  repairOnly = false,
) {
  if (
    page.location?.id !== rink.speedhive_id ||
    !Array.isArray(page.activities) ||
    !Number.isSafeInteger(page.activityCount) ||
    page.activityCount < page.activities.length ||
    page.activities.length > 100 ||
    (page.activities.length &&
      offset + page.activities.length > page.activityCount) ||
    (!page.activities.length && page.activityCount > offset)
  )
    throw Error('Invalid activity page');
  if (offset > 0 && !page.activities.length) {
    // Deletions can move the last page behind an old cursor. An empty tail
    // is not evidence that all previously observed sessions disappeared.
    if (repairOnly || checkpoint)
      await db(
        repairOnly
          ? 'UPDATE cadology.sync_state SET repair_offset=0 WHERE rink_id=$1 AND year=$2'
          : 'UPDATE cadology.sync_state SET page_offset=0,complete=false,covered_from=NULL WHERE rink_id=$1 AND year=$2',
        [rink.id, year],
      );
    return { through: 0, done: true, size: 0 };
  }
  const length = page.location.trackLength;
  if (!Number.isInteger(length) || length <= 0)
    throw Error('Missing track length');
  const rows = new Map();
  let earliest: string | null = null;
  const hashes = await identify(
    db,
    page.activities.map((a: { chipCode?: string }) => a.chipCode ?? ''),
  );
  for (const [index, a] of page.activities.entries()) {
    if (
      rows.has(a.id) ||
      !Number.isSafeInteger(a.id) ||
      !Number.isFinite(Date.parse(a.startTime))
    )
      throw Error('Invalid activity');
    const end = a.endTime ?? null;
    if (end && !Number.isFinite(Date.parse(end)))
      throw Error('Invalid end time');
    const day = localDay(new Date(end ?? a.startTime), rink.timezone);
    if (!earliest || day < earliest) earliest = day;
    const code = a.chipCode?.trim();
    if (code && !/^[A-Z0-9_-]{1,64}$/i.test(code))
      throw Error('Invalid chip code');
    rows.set(a.id, {
      sid: a.id,
      code: code || null,
      label: boardName(a.chipLabel, code ?? ''),
      hash: code ? hashes[index] : '',
      started: a.startTime,
      ended: end,
    });
  }
  // Commit the whole page and its checkpoint together. Overlap pages since recent rides can move.
  const done = offset + page.activities.length >= page.activityCount;
  const last = page.activities.at(-1);
  const through = last ? Date.parse(last.endTime ?? last.startTime) : 0;
  const next = done ? 0 : offset + Math.max(1, page.activities.length - 10);
  if (repairOnly) {
    // Update only known activities. A repair must never advance discovery,
    // enqueue historical sessions or match a reassigned transponder.
    await db(
      `WITH patched AS (
      UPDATE cadology.activity a SET chip_code=i.code, board_name=i.label
      FROM jsonb_to_recordset($1::jsonb) i(sid bigint,code text,label text,hash text)
      WHERE a.rink_id=$2 AND a.speedhive_id=i.sid AND a.skater_hash=i.hash
      AND a.chip_code IS NULL AND i.code IS NOT NULL
      AND NOT EXISTS (SELECT FROM cadology.exclusion e WHERE e.skater_hash=i.hash)
    ) UPDATE cadology.sync_state SET repair_offset=$4 WHERE rink_id=$2 AND year=$3`,
      [JSON.stringify([...rows.values()]), rink.id, year, done ? null : next],
    );
    return { through, done, size: page.activities.length };
  }
  await db(
    `WITH input AS (
 SELECT * FROM jsonb_to_recordset($1::jsonb) i(sid bigint,code text,label text,hash text,started timestamptz,ended timestamptz)
 ), saved AS (
 INSERT INTO cadology.activity AS a(speedhive_id,rink_id,chip_code,board_name,skater_hash,started_at,ended_at,track_length_m,status,due,seen_at)
 SELECT sid,$2,code,label,hash,started,ended,$3,case when hash='' then 'hidden' else 'pending' end,
 greatest($4::timestamptz,coalesce(ended,$4::timestamptz)+interval '15 minutes'),$4 FROM input
 WHERE NOT EXISTS (SELECT FROM cadology.exclusion e WHERE e.skater_hash=hash)
 ON CONFLICT(speedhive_id) DO UPDATE SET seen_at=$4,chip_code=excluded.chip_code,board_name=excluded.board_name,
 started_at=excluded.started_at, ended_at=excluded.ended_at,skater_hash=excluded.skater_hash,
 status=case when excluded.skater_hash='' or a.due='infinity' then 'hidden'
 when (a.started_at,a.ended_at,a.skater_hash) is distinct from (excluded.started_at,excluded.ended_at,excluded.skater_hash)
 or a.status='hidden' or (a.status='complete' and a.ended_at is null and a.synced_at<$4::timestamptz-interval '1 hour')
 then 'pending' else a.status end,
 attempts=case when a.ended_at is distinct from excluded.ended_at then 0 else a.attempts end,
 due=case when a.due='infinity' then a.due when a.ended_at is distinct from excluded.ended_at then excluded.due else a.due end
 )
 INSERT INTO cadology.sync_state AS s(rink_id,year,page_offset,last_count,covered_from,last_sync,last_success,complete,cycle_start)
 VALUES($2,$5,$6,$7,$8,$4,$4,$9,$4)
 ON CONFLICT(rink_id,year) DO UPDATE SET last_sync=$4,last_success=$4,
 repair_offset=CASE WHEN s.repair_offset=0 AND $10=0 THEN nullif($6,0) ELSE s.repair_offset END,
 covered_from=CASE WHEN $11 THEN least(s.covered_from,$8::date) ELSE s.covered_from END,
 complete=s.complete OR ($9 AND $11),
 page_offset=case when NOT $11 THEN s.page_offset
 WHEN $10=0 AND s.page_offset>0 AND NOT $9 THEN s.page_offset ELSE $6 END,
 last_count=$7`,
    [
      JSON.stringify([...rows.values()]),
      rink.id,
      length,
      now.toISOString(),
      year,
      next,
      page.activityCount,
      done ? year + '-01-01' : earliest,
      done,
      offset,
      checkpoint,
    ],
  );
  if (checkpoint && done) {
    // Hide missing results after a full pass. Never delete on the basis of a moving list.
    await db(
      `UPDATE cadology.activity SET status='hidden' WHERE rink_id=$1
 AND extract(year FROM started_at AT TIME ZONE $3)=$2
 AND seen_at<(SELECT cycle_start FROM cadology.sync_state WHERE rink_id=$1 AND year=$2)
 AND status<>'hidden'`,
      [rink.id, year, rink.timezone],
    );
    await db(
      'UPDATE cadology.sync_state SET cycle_start=$3 WHERE rink_id=$1 AND year=$2',
      [rink.id, year, now.toISOString()],
    );
  }
  return { through, done, size: page.activities.length };
}

async function save(db: Query, id: string, m: Measurements, length: number) {
  const stats = calculate(m, length);
  const digest = createHash('sha256').update(JSON.stringify(m)).digest('hex');
  await db(
    `WITH stored AS (
 INSERT INTO cadology.activity_measurements AS old
 VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
 ON CONFLICT(activity_id) DO UPDATE SET durations_ms=$2, offsets_ms=$3,numbers=$4,boundaries=$5,statuses=$6,
 source_count=$7,training_ms=$8,format_version=$9,checksum=$10 WHERE old.checksum<>$10
 ), stats AS (
 INSERT INTO cadology.activity_statistics(activity_id,version,lap_count,distance_m,duration_ms,fastest_ms,average_ms,active_ms)
 VALUES($1,$11,$12,$13,$14,$15,$16,$17)
 ON CONFLICT(activity_id,version) DO UPDATE SET lap_count=$12,distance_m=$13,duration_ms=$14,
 fastest_ms=$15,average_ms=$16,active_ms=$17,calculated_at=now()
 ) UPDATE cadology.activity SET status='complete',synced_at=now(),attempts=0 WHERE id=$1`,
    [
      id,
      m.durations_ms,
      m.offsets_ms,
      m.numbers,
      m.boundaries,
      m.statuses,
      m.source_count,
      m.training_ms,
      m.format_version,
      digest,
      calculationVersion,
      stats.lap_count,
      stats.distance_m,
      stats.duration_ms,
      stats.fastest_ms,
      stats.average_ms,
      stats.active_ms,
    ],
  );
}

// Rebuild a candidate version without publishing it or making provider calls.
export async function recalculate(db: Query) {
  const rows = await db(
    `SELECT m.*,a.track_length_m FROM cadology.activity_measurements m
 JOIN cadology.activity a ON a.id=m.activity_id
 LEFT JOIN cadology.activity_statistics s ON s.activity_id=a.id AND s.version=$1
 WHERE a.status='complete' AND (s.activity_id IS NULL OR s.calculated_at<a.synced_at)
 ORDER BY m.activity_id LIMIT 500`,
    [calculationVersion],
  );
  for (const r of rows) {
    const s = calculate(r as Measurements, r.track_length_m);
    await db(
      `INSERT INTO cadology.activity_statistics VALUES($1,$2,$3,$4,$5,$6,$7,$8,now())
 ON CONFLICT(activity_id,version) DO UPDATE SET lap_count=$3,distance_m=$4,duration_ms=$5,fastest_ms=$6,average_ms=$7,active_ms=$8,calculated_at=now()`,
      [
        r.activity_id,
        calculationVersion,
        s.lap_count,
        s.distance_m,
        s.duration_ms,
        s.fastest_ms,
        s.average_ms,
        s.active_ms,
      ],
    );
  }
  return rows.length;
}

export async function run({
  db,
  now = new Date(),
  get = fetchSource,
  sleep = wait,
  limit = 50,
  backfill = false,
  reconcile = false,
}: Options) {
  const max = Math.min(50, limit);
  const [key] = await identify(db, ['cadology:key-check']);
  const [control] = await db(
    `UPDATE cadology.control SET key_check=coalesce(key_check,$1)
 WHERE (key_check IS NULL OR key_check=$1) RETURNING *`,
    [key],
  );
  if (!control || control.version !== calculationVersion)
    throw Error('HMAC key or calculation version mismatch');
  let used = 0,
    errors = 0;
  const deadline = Date.now() + 480000;
  let failureStreak = 0;
  let denials = control.consecutive_denials;
  let denied = 0,
    incomplete = 0,
    throttled = false;
  const listPath = (location: number, year: number, offset: number) =>
    `/locations/${location}/activities?year=${year}&count=100&offset=${offset}&order=desc`;
  // Always allow the live head. Reserve a full page before moving any
  // historical cursor, including during nightly reconciliation.
  async function room() {
    const [row] =
      await db(`SELECT count(*)::int AS queued FROM cadology.activity
      WHERE status IN ('pending','retry')`);
    if (row.queued <= 400) return true;
    throttled = true;
    return false;
  }
  if (control.blocked) throw Error('Provider paused: manual review required');
  const stop = new Error('Budget exhausted or paused');
  async function request(path: string) {
    if (used >= max || Date.now() >= deadline) throw stop;
    if (used) await sleep(2000 + Math.random() * 400);
    const reserved =
      await db(`UPDATE cadology.control SET budget_day=current_date,used=case when budget_day=current_date then used+1 else 1 end
 WHERE NOT blocked AND (resume_at IS NULL OR resume_at<=now()) AND (budget_day IS DISTINCT FROM current_date OR used<4800) RETURNING used`);
    if (!reserved.length) throw stop;
    used++;
    try {
      const result = await get(path);
      failureStreak = 0;
      return result;
    } catch (e) {
      errors++;
      const status = e instanceof UpstreamError ? e.status : 0;
      if (
        status === 401 &&
        path.startsWith('/training/activities/') &&
        e instanceof UpstreamError &&
        !e.pause
      )
        throw e;
      if (status === 404) throw e;
      if ([401, 403, 429, 503].includes(status) || ++failureStreak >= 3) {
        await db(
          "UPDATE cadology.control SET blocked=$1,resume_at=now()+$2::int*interval '1 second'",
          [
            [401, 403].includes(status),
            Math.ceil(Math.max(1800, e instanceof UpstreamError ? e.pause : 0)),
          ],
        );
        throw new Error(
          'Provider paused: ' +
            status +
            (path.startsWith('/locations/') ? ' (list)' : ' (sessions)'),
        );
      }
      if (path.startsWith('/locations/')) {
        await db(
          "UPDATE cadology.control SET resume_at=now()+interval '30 minutes'",
        );
      }
      throw e;
    }
  }
  try {
    const rinks = await db(
      'SELECT * FROM cadology.rink WHERE enabled ORDER BY id',
    );
    for (const rink of rinks) {
      const today = localDay(now, rink.timezone);
      const year = Number(today.slice(0, 4));
      const years = [year];
      if (backfill || today.slice(5, 7) < '07') years.push(year - 1);
      if (backfill && today.slice(5, 7) < '07') years.push(year - 2);
      const repairs = await db(
        `SELECT year,repair_offset FROM cadology.sync_state
        WHERE rink_id=$1 AND repair_offset IS NOT NULL ORDER BY year DESC`,
        [rink.id],
      );
      for (const y of years) {
        if (y !== year && !(await room())) continue;
        const list = async (offset: number, checkpoint = true) =>
          discover(
            db,
            rink,
            y,
            offset,
            await request(listPath(rink.speedhive_id, y, offset)),
            now,
            checkpoint,
          );
        const state = async () =>
          (
            await db(
              'SELECT * FROM cadology.sync_state WHERE rink_id=$1 AND year=$2',
              [rink.id, y],
            )
          )[0];
        const previous = await state();
        if (
          y === year ||
          !previous ||
          reconcile ||
          (previous.page_offset === 0 && !previous.complete)
        ) {
          let batch = await list(0);
          // Catch up after a busy interval before spending calls on older sessions.
          let offset = 0;
          const cutoff = previous
            ? Date.parse(previous.last_success) - 900000
            : 0;
          while (
            y === year &&
            previous &&
            !batch.done &&
            batch.through >= cutoff &&
            used < Math.min(10, max)
          ) {
            offset += Math.max(1, batch.size - 10);
            batch = await list(offset, false);
          }
          if (
            y === year &&
            previous &&
            !batch.done &&
            batch.through >= cutoff
          ) {
            await db(
              'UPDATE cadology.sync_state SET complete=false,covered_from=NULL,page_offset=0 WHERE rink_id=$1 AND year=$2',
              [rink.id, y],
            );
          }
        }
        const checkpoint = await state();
        if (
          checkpoint.page_offset &&
          (backfill || reconcile) &&
          (await room())
        ) {
          const offset = checkpoint.page_offset;
          await list(offset);
        }
      }
      // At most one extra list page per rink and run, within the shared budget.
      for (const repair of repairs) {
        const [state] = await db(
          `SELECT repair_offset, EXISTS(
          SELECT FROM cadology.activity a WHERE a.rink_id=$1 AND a.chip_code IS NULL
          AND a.skater_hash<>'' AND extract(year FROM a.started_at AT TIME ZONE $3)=$2
          AND NOT EXISTS (SELECT FROM cadology.exclusion e WHERE e.skater_hash=a.skater_hash)
        ) AS missing FROM cadology.sync_state WHERE rink_id=$1 AND year=$2`,
          [rink.id, repair.year, rink.timezone],
        );
        if (state.repair_offset == null) continue;
        if (!state.missing) {
          await db(
            'UPDATE cadology.sync_state SET repair_offset=NULL WHERE rink_id=$1 AND year=$2',
            [rink.id, repair.year],
          );
          continue;
        }
        const offset = state.repair_offset;
        const page = await request(
          listPath(rink.speedhive_id, repair.year, offset),
        );
        await discover(db, rink, repair.year, offset, page, now, false, true);
        break;
      }
    }
    const rows = await db(
      `SELECT a.id,a.speedhive_id,a.started_at,a.attempts,a.track_length_m FROM cadology.activity a JOIN cadology.rink r ON r.id=a.rink_id
 WHERE r.enabled AND (a.status IN ('pending','retry') OR ($3 AND status='complete' AND
 a.started_at>=$1::timestamptz-interval '2 days' AND a.synced_at<$1::timestamptz-interval '12 hours')) AND a.due<=$1 AND NOT EXISTS
 (SELECT FROM cadology.exclusion e WHERE e.skater_hash=a.skater_hash)
 ORDER BY (status='complete'),a.started_at DESC LIMIT $2`,
      [now.toISOString(), max - used, reconcile],
    );
    for (const a of rows) {
      let m;
      let received = false;
      try {
        const data = await request(
          '/training/activities/' + a.speedhive_id + '/sessions',
        );
        received = true;
        m = measurements(data, new Date(a.started_at));
      } catch (e) {
        if (e === stop || String(e).includes('Provider paused')) throw e;
        if (e instanceof UpstreamError && e.status === 401) {
          denied++;
          const [state] = await db(
            `WITH withheld AS (
            UPDATE cadology.activity SET status='hidden',due='infinity' WHERE id=$1
          ) UPDATE cadology.control SET consecutive_denials=consecutive_denials+1,
            resume_at=CASE WHEN consecutive_denials>=4 THEN now()+interval '30 minutes' ELSE resume_at END
            RETURNING consecutive_denials`,
            [a.id],
          );
          denials = state.consecutive_denials;
          if (denials >= 5)
            throw Error(
              'Provider paused: consecutive 401 (sessions), cooldown',
            );
          continue;
        }
        if (received) {
          incomplete++;
          errors++;
        }
        const status =
          e instanceof UpstreamError && e.status === 404
            ? 'hidden'
            : a.attempts >= 3
              ? 'failed'
              : 'retry';
        await db(
          "UPDATE cadology.activity SET status=$2,attempts=attempts+1,due=now()+interval '15 minutes'*power(2,attempts) WHERE id=$1",
          [a.id, status],
        );
        continue;
      }
      if (denials) {
        await db('UPDATE cadology.control SET consecutive_denials=0');
        denials = 0;
      }
      await save(db, a.id, m, a.track_length_m);
    }
  } catch (e) {
    if (e !== stop) throw e;
  }
  const [counts] = await db(`SELECT
    count(*) FILTER(WHERE status IN ('pending','retry'))::int queued,
    count(*) FILTER(WHERE status='failed')::int failed,
    count(*) FILTER(WHERE chip_code IS NULL AND skater_hash<>'' AND status<>'hidden')::int AS missing_codes
    FROM cadology.activity`);
  return { requests: used, errors, denied, incomplete, throttled, ...counts };
}
