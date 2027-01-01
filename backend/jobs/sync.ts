import { registerLeiden } from './leiden.ts';
import { createHash } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';
import { type Query } from '../db.ts';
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
  leiden?: { retry: boolean; selected?: string; backfill: boolean };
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
) {
  // Speedhive returns an unidentified location for a year with no rides yet.
  // Without a rink identity this page cannot establish coverage or hide rides.
  if (
    page?.location?.id === 0 &&
    page.location.trackLength === 0 &&
    page.activityCount === 0 &&
    Array.isArray(page.activities) &&
    page.activities.length === 0
  )
    return { through: 0, done: true, size: 0 };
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
    if (checkpoint)
      await db(
        'UPDATE cadology.sync_state SET page_offset=0,complete=false,covered_from=NULL WHERE rink_id=$1 AND year=$2',
        [rink.id, year],
      );
    return { through: 0, done: true, size: 0 };
  }
  const length = page.location.trackLength;
  if (!Number.isInteger(length) || length !== rink.track_length_m)
    throw Error('Unexpected track length');
  const rows = new Map();
  let earliest: string | null = null;
  for (const a of page.activities) {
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
      code: code?.toUpperCase() || null,
      label: boardName(a.chipLabel, code ?? ''),
      started: a.startTime,
      ended: end,
    });
  }
  // Commit the whole page and its checkpoint together. Overlap pages since recent rides can move.
  const done = offset + page.activities.length >= page.activityCount;
  const last = page.activities.at(-1);
  const through = last ? Date.parse(last.endTime ?? last.startTime) : 0;
  const next = done ? 0 : offset + Math.max(1, page.activities.length - 10);
  // The latest observation wins even when a page contains several rides
  // by one transponder. RETURNING supplies IDs in the same SQL snapshot.
  await db(
    `WITH input AS (
 SELECT * FROM jsonb_to_recordset($1::jsonb) i(sid bigint,code text,label text,started timestamptz,ended timestamptz)
 ), latest AS (
 SELECT DISTINCT ON (code) code,label,started,sid FROM input
 WHERE code IS NOT NULL ORDER BY code,started DESC,sid DESC
 ), devices AS (
 INSERT INTO cadology.transponder AS t(chip_code,board_name,label_started_at,label_speedhive_id)
 SELECT code,label,started,sid FROM latest WHERE NOT cadology_private.excluded(code)
 ON CONFLICT(chip_code) DO UPDATE SET (board_name,label_started_at,label_speedhive_id)=(
   SELECT label,stamp,source_id FROM (VALUES
     (excluded.board_name,excluded.label_started_at,excluded.label_speedhive_id,1),
     (t.board_name,t.label_started_at,t.label_speedhive_id,0)
   ) AS candidates(label,stamp,source_id,priority)
   ORDER BY stamp DESC,source_id DESC,priority DESC LIMIT 1
 )
 RETURNING id,chip_code
 ), saved AS (
 INSERT INTO cadology.activity AS a(speedhive_id,rink_id,transponder_id,started_at,ended_at,track_length_m,status,due,seen_at)
 SELECT sid,$2,d.id,started,ended,$3,case when d.id IS NULL then 'hidden' else 'pending' end,
 greatest($4::timestamptz,coalesce(ended,$4::timestamptz)+interval '15 minutes'),$4 FROM input
 LEFT JOIN devices d ON d.chip_code=input.code WHERE input.code IS NULL OR d.id IS NOT NULL
 ON CONFLICT(speedhive_id) DO UPDATE SET seen_at=$4,
 rink_id=excluded.rink_id, track_length_m=excluded.track_length_m,
 started_at=excluded.started_at, ended_at=excluded.ended_at,transponder_id=excluded.transponder_id,
 status=case when excluded.transponder_id IS NULL or a.due='infinity' then 'hidden'
 when a.rink_id<>excluded.rink_id or (a.started_at,a.ended_at,a.transponder_id) is distinct from (excluded.started_at,excluded.ended_at,excluded.transponder_id)
 or a.status='hidden' or (a.status='complete' and a.ended_at is null and a.synced_at<$4::timestamptz-interval '1 hour')
 then 'pending' else a.status end,
 attempts=case when a.ended_at is distinct from excluded.ended_at then 0 else a.attempts end,
 due=case when a.due='infinity' then a.due when a.ended_at is distinct from excluded.ended_at then excluded.due else a.due end
 )
 INSERT INTO cadology.sync_state AS s(rink_id,year,page_offset,last_count,covered_from,last_sync,last_success,complete,cycle_start)
 VALUES($2,$5,$6,$7,$8,$4,$4,$9,$4)
 ON CONFLICT(rink_id,year) DO UPDATE SET last_sync=$4,last_success=$4,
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
  leiden,
  reconcile = false,
}: Options) {
  const max = Math.min(50, limit);
  const [control] = await db(
    'SELECT version,consecutive_denials,blocked FROM cadology.control',
  );
  if (!control || control.version !== calculationVersion)
    throw Error('Calculation version mismatch');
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
  async function request(path: string, registration = false) {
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
      // A refused one-off probe is latched separately from regular imports.
      if (
        registration &&
        [401, 403].includes(status) &&
        e instanceof UpstreamError &&
        !e.pause
      )
        throw e;
      if (registration && !status) throw new UpstreamError(0, null);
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
    if (leiden && max >= 2) {
      const [budget] = await db(`SELECT 1 FROM cadology.control WHERE
        (resume_at IS NULL OR resume_at<=now()) AND (budget_day IS DISTINCT FROM current_date OR used<=4798)`);
      if (budget)
        await registerLeiden(
          db,
          (path) => request(path, true),
          Number(localDay(now, 'Europe/Amsterdam').slice(0, 4)),
          leiden.retry,
          leiden.selected,
        );
    }
    const rinks = await db(
      `SELECT r.* FROM cadology.rink r WHERE enabled ORDER BY
        (SELECT count(*) FROM cadology.activity a WHERE a.rink_id=r.id AND status IN ('pending','retry')),r.id`,
    );
    // Refresh all heads before advancing any historical cursor.
    for (const live of [true, false]) {
      for (const rink of rinks) {
        const history = rink.city === 'Leiden' ? !!leiden?.backfill : backfill;
        if (!live && !history) continue;
        const today = localDay(now, rink.timezone);
        const year = Number(today.slice(0, 4));
        const years = [year];
        if (!live) years.push(year - 1);
        if (!live && today.slice(5, 7) < '07') years.push(year - 2);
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
            live ||
            (y !== year &&
              (!previous ||
                reconcile ||
                (previous.page_offset === 0 && !previous.complete)))
          ) {
            const firstCall = used;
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
              used - firstCall < 10 &&
              used < max - (rinks.length - 1)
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
          if (live) continue;
          const checkpoint = await state();
          if (checkpoint?.page_offset && (await room())) {
            const offset = checkpoint.page_offset;
            await list(offset);
          }
        }
      }
    }
    // Alternate venues within each priority tier. Spare slots go to any remaining work.
    const rows = await db(
      `WITH ready AS (
      SELECT a.id,a.rink_id,a.speedhive_id,a.started_at,a.attempts,a.track_length_m,
      CASE WHEN status='complete' THEN 2 WHEN a.started_at >= $1::timestamptz-interval '2 days' THEN 0 ELSE 1 END tier
      FROM cadology.activity a JOIN cadology.rink r ON r.id=a.rink_id
 WHERE r.enabled AND (a.status IN ('pending','retry') OR ($3 AND status='complete' AND
 a.started_at>=$1::timestamptz-interval '2 days' AND a.synced_at<$1::timestamptz-interval '12 hours')) AND a.due<=$1 AND a.transponder_id IS NOT NULL
 )
 SELECT * FROM ready ORDER BY tier,
 row_number() OVER (PARTITION BY tier,rink_id ORDER BY started_at DESC,id),rink_id LIMIT $2`,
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
    count(*) FILTER(WHERE transponder_id IS NULL AND status<>'hidden')::int AS missing_codes
    FROM cadology.activity`);
  const byRink = await db(`SELECT r.city, max(a.synced_at) AS latest_detail,
    count(*) FILTER(WHERE a.status IN ('pending','retry'))::int queued,
    count(*) FILTER(WHERE a.status='failed')::int failed,
    count(*) FILTER(WHERE a.status='hidden')::int hidden,
    (SELECT json_agg(json_build_object('year',year,'offset',page_offset,'total',last_count,'complete',complete,'coveredFrom',covered_from) ORDER BY year DESC)
      FROM cadology.sync_state WHERE rink_id=r.id) AS coverage
    FROM cadology.rink r LEFT JOIN cadology.activity a ON a.rink_id=r.id WHERE r.enabled GROUP BY r.id ORDER BY r.id`);
  return {
    byRink,
    requests: used,
    errors,
    denied,
    incomplete,
    throttled,
    ...counts,
  };
}
