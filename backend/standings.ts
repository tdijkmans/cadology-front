import { connect, transponderIds, type Query } from './db.ts';
const metrics = {
  laps: 'sum(lap_count)',
  distance: 'sum(distance_m)',
  fastest: 'min(fastest_ms)',
  speed: 'max(round(3600.0*track_length_m/nullif(fastest_ms,0),2))',
  activities: 'count(*)',
  days: 'count(distinct day)',
  longest: 'max(distance_m)',
};
const iso = (d: Date) => d.toISOString().slice(0, 10);
function validate(ok: unknown): asserts ok {
  if (!ok) throw Object.assign(Error('Invalid filters'), { status: 400 });
}
function date(value: unknown) {
  validate(typeof value === 'string' && /^20\d\d-\d\d-\d\d$/.test(value));
  const d = new Date(value + 'T00:00:00Z');
  validate(Number.isFinite(+d) && iso(d) === value);
  return d;
}
function period(input: Record<string, any>, today: string) {
  const start = date(input.date ?? today);
  const end = new Date(start);
  switch (input.period ?? 'week') {
    case 'day':
      break;
    case 'week':
      start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7));
      end.setTime(+start + 6 * 86400000);
      break;
    case 'month':
      start.setUTCDate(1);
      end.setUTCMonth(end.getUTCMonth() + 1, 0);
      break;
    case 'season':
      start.setUTCFullYear(
        start.getUTCFullYear() - Number(start.getUTCMonth() < 6),
        6,
        1,
      );
      end.setUTCFullYear(start.getUTCFullYear() + 1, 5, 30);
      break;
    case 'custom':
      end.setTime(+date(input.until));
      break;
    default:
      validate(false);
  }
  validate(
    +start <= +end && +end - +start <= 365 * 86400000 && iso(start) <= today,
  );
  return [iso(start), iso(end) > today ? today : iso(end)];
}
export async function leaderboard(
  db: Query,
  input: Record<string, any>,
  mode = 'board',
  now = new Date(),
) {
  if (mode === 'rinks')
    return {
      rinks: await db(
        'SELECT id,name,city,timezone,track_length_m FROM cadology.rink WHERE enabled ORDER BY name',
      ),
    };
  const rink = Number(input.rinkId ?? 2822);
  const metric = input.metric ?? 'laps';
  const page = Number(input.page ?? 1);
  validate(
    Number.isSafeInteger(rink) &&
      rink > 0 &&
      rink <= 2147483647 &&
      typeof metric === 'string' &&
      Object.hasOwn(metrics, metric),
  );
  validate(Number.isInteger(page) && page >= 1 && page <= 10000);
  const code = (s: unknown) =>
    typeof s === 'string' && /^[A-Z0-9_-]{1,64}$/i.test(s);
  validate(input.mine == null || code(input.mine));
  const group = input.members ?? [];
  validate(Array.isArray(group) && group.length <= 50 && group.every(code));
  const search = input.search ?? '';
  validate(typeof search === 'string' && search.length <= 100);
  validate(input.around == null || typeof input.around === 'boolean');
  const favorites = input.favorites;
  if (favorites != null) {
    validate(
      Array.isArray(favorites) &&
        !group.length &&
        favorites.length + Number(!!input.mine) <= 50 &&
        favorites.every(
          (key) => typeof key === 'string' && /^[a-f0-9]{32}$/.test(key),
        ),
    );
  }
  const ids = await transponderIds(
    db,
    input.mine ? [...group, input.mine] : group,
  );
  const mine = input.mine ? ids.pop()! : '0';
  // A stable public bookmark, independent of the display name. Never used for authorization.
  const bookmark = "md5('mijn-ijstijden:' || transponder_id::text)";
  if (favorites != null) {
    const matches = favorites.length
      ? await db(
          `SELECT transponder_id::text AS id FROM cadology.board_names WHERE ${bookmark}=ANY($1::text[])`,
          [favorites],
        )
      : [];
    // Keep an empty or obsolete list scoped, even for an anonymous visitor.
    ids.push(mine, ...matches.map((r) => r.id));
  }
  const [location] = await db(
    'SELECT name,timezone FROM cadology.rink WHERE id=$1 AND enabled',
    [rink],
  );
  if (!location) throw Object.assign(Error('Unknown rink'), { status: 404 });
  const today = new Intl.DateTimeFormat('sv-SE', {
    timeZone: location.timezone,
  }).format(now);
  const [start, end] = period(input, today);
  const params = [rink, start, end, location.timezone];
  const where = `rink_id=$1 AND started_at>=($2::date::timestamp AT TIME ZONE $4)
 AND started_at<(($3::date+1)::timestamp AT TIME ZONE $4)`;
  const [coverage] = await db(
    `WITH years AS (
 SELECT y,least($3::date,make_date(y,12,31)) last_day,greatest($2::date,make_date(y,1,1)) first_day
 FROM generate_series(extract(year from $2::date)::int,extract(year from $3::date)::int) y)
 SELECT (SELECT max(last_success) FROM cadology.sync_state WHERE rink_id=$1) updated,
 (SELECT to_char(min(s.covered_from),'YYYY-MM-DD') FROM years
 JOIN cadology.sync_state s ON s.year=years.y AND s.rink_id=$1) AS "coveredFrom",
 (SELECT version FROM cadology.current_version) version,
 (SELECT bool_and(coalesce(s.complete OR s.covered_from<years.first_day,false))
 FROM years LEFT JOIN cadology.sync_state s ON s.year=years.y AND s.rink_id=$1) scanned,
 count(*) filter(where status='complete')::int processed,
 count(*) filter(where status<>'complete')::int pending FROM cadology.coverage WHERE ${where}`,
    params,
  );
  const info = {
    start,
    end,
    metric,
    ...coverage,
    partial:
      !coverage.scanned ||
      coverage.pending > 0 ||
      !coverage.updated ||
      (+now - Date.parse(coverage.updated) > 7200000 && end === today),
  };
  if (mode === 'status') return info;
  const expr = metrics[metric as keyof typeof metrics];
  const order = metric === 'fastest' ? 'ASC' : 'DESC';
  const base = `WITH filtered AS (
 SELECT transponder_id,lap_count,distance_m,track_length_m,fastest_ms,(started_at AT TIME ZONE $4)::date AS day
 FROM cadology.published WHERE ${where} AND (cardinality($5::bigint[])=0 OR transponder_id=ANY($5::bigint[]))
 )`;
  const args = [...params, ids, mine];
  if (mode === 'progress') {
    validate(!!input.mine);
    const op =
      metric === 'fastest'
        ? 'min'
        : metric === 'longest' || metric === 'speed'
          ? 'max'
          : 'sum';
    const points = await db(
      `${base}, daily AS (
 SELECT day,transponder_id,${expr} score FROM filtered GROUP BY day,transponder_id
 ), series AS (
 SELECT $2::date+i AS day,transponder_id FROM generate_series(0,$3::date-$2::date) i CROSS JOIN (SELECT DISTINCT transponder_id FROM daily) r
 ), running AS (
 SELECT day,transponder_id,${op}(score) over(partition by transponder_id order by day) total
 FROM series LEFT JOIN daily USING(day,transponder_id)
 ), ranked AS (
 SELECT day,transponder_id,rank() over(partition by day order by total ${order})::int rank FROM running WHERE total IS NOT NULL
 ) SELECT day::text,rank FROM ranked WHERE transponder_id=$6 ORDER BY day`,
      args,
    );
    return { ...info, points };
  }
  const offset = (page - 1) * 50;
  const results = await db(
    `${base}, totals AS (
 SELECT transponder_id,${expr} score,sum(lap_count) laps,sum(distance_m) metres FROM filtered GROUP BY transponder_id
 ), ranked AS (
 SELECT rank() over(order by score ${order})::int rank,row_number() over(order by score ${order},transponder_id)::int pos,
 count(*) over()::int participants,score::float8,laps::int,metres::bigint,transponder_id
 FROM totals WHERE score IS NOT NULL
 ), named AS (
 SELECT ranked.*,b.board_name AS name,
 CASE WHEN b.board_name IS NOT NULL THEN ${bookmark} END AS bookmark,
 count(*) over(partition by lower(b.board_name))>1 AS duplicate,
 transponder_id=$6 mine,array_position($5::bigint[],transponder_id) member,
 ($8::text='' OR strpos(lower(b.board_name),lower($8))>0 OR
   (b.board_name IS NOT NULL AND transponder_id=(SELECT cadology.lookup_transponder($8)))) IS TRUE AS matches
 FROM ranked LEFT JOIN cadology.board_names b USING(transponder_id)
 ), numbered AS (
 SELECT *,count(*) filter(where matches) over(order by pos)::int AS ordinal,
 count(*) filter(where matches) over()::int AS found FROM named
 ), self AS (SELECT rank,pos FROM numbered WHERE mine)
 SELECT rank,pos,participants,score,laps,metres::float8,name,bookmark,duplicate,mine,member,found,
 CASE WHEN $9::boolean AND EXISTS(SELECT FROM self) THEN abs(pos-(SELECT pos FROM self))<=5
 ELSE matches AND ordinal BETWEEN $7::int+1 AND $7::int+50 END AS visible
 FROM numbered
 WHERE (matches AND ordinal BETWEEN $7::int+1 AND $7::int+50)
 OR ($9::boolean AND abs(pos-(SELECT pos FROM self))<=5)
 OR pos IN (1,10,25,100) OR mine OR pos=(SELECT rank-1 FROM self) ORDER BY pos`,
    [...args, offset, search.trim(), !!input.around && !search.trim()],
  );
  const me = results.find((r) => r.mine);
  return {
    ...info,
    page,
    participants: results[0]?.participants ?? 0,
    found: results[0]?.found ?? 0,
    me: me ?? null,
    targets: me
      ? results.filter(
          (r) =>
            r.pos === me.rank - 1 ||
            ([10, 25, 100].includes(r.pos) && r.pos < me.rank),
        )
      : [],
    rows: results.filter((r) => r.visible),
  };
}
export async function serve(input: Record<string, any>, mode: string) {
  const url = process.env.DATABASE_URL;
  if (!url) throw Object.assign(Error('Not configured'), { status: 503 });
  return leaderboard(connect(url), input, mode);
}
