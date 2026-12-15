// Cadology | DigitalOcean Web Function | Node.js 24 | entry point: main
// GET /skater/:chipCode, /current/:chipCode, /previous/:chipCode
// Editor test: {"action":"current","chipCode":"YOUR_CODE"}
const api = 'https://practice-api.speedhive.com/api/v1';
const calendar = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Amsterdam', year: 'numeric', month: 'numeric'
});

function seasonStart(date) {
  const parts = Object.fromEntries(calendar.formatToParts(date).map(p => [p.type, p.value]));
  return Number(parts.year) - (Number(parts.month) < 7 ? 1 : 0);
}

// DigitalOcean supplies CORS headers. Adding them here duplicates Allow-Origin.
function reply(statusCode, body) {
  const result = {
    statusCode,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    },
    body
  };
  if (Buffer.byteLength(JSON.stringify(result)) > 995000) {
    return reply(502, { message: 'Response exceeds the function size budget. Try ?summary=1 for a season without laps.' });
  }
  return result;
}

function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}

async function speedhive(path, signal) {
  const headers = { Accept: 'application/json', Origin: 'https://sporthive.com' };
  if (process.env.MYLAPS_API_KEY) headers.Apikey = process.env.MYLAPS_API_KEY;
  const response = await fetch(api + path, {
    headers, redirect: 'error', signal: AbortSignal.any([signal, AbortSignal.timeout(10000)])
  });
  if (response.status === 404) fail(404, 'Chip or activity not found');
  if (response.status === 429) fail(503, 'Speedhive is busy. Please retry later.');
  if (!response.ok) fail(502, 'Speedhive returned HTTP ' + response.status);
  return response.json();
}

async function yearActivities(code, year, signal) {
  const rows = new Map();
  for (let page = 0; page < 50; page++) {
    const path = '/chips/code/' + encodeURIComponent(code) +
      '/training/activities?year=' + year + '&count=100&offset=' + rows.size;
    const { activities, activityCount } = await speedhive(path, signal);
    if (!Array.isArray(activities)) fail(502, 'Missing activity list');
    const before = rows.size;
    for (const activity of activities) {
      if (!Number.isSafeInteger(activity.id) || !Number.isFinite(Date.parse(activity.startTime))) {
        fail(502, 'Invalid activity data');
      }
      rows.set(activity.id, activity);
    }
    if (activityCount == null || rows.size >= activityCount) return [...rows.values()];
    if (rows.size === before) break;
  }
  fail(502, 'Incomplete activity list');
}

function seconds(value) {
  if (value == null || value === '') return null;
  const parts = String(value).replace(',', '.').split(':');
  if (parts.length > 3 || parts.some(p => !/^\d+(\.\d+)?$/.test(p))) return null;
  return Math.round(parts.reduce((n, p) => n * 60 + Number(p), 0) * 1000) / 1000;
}

function speed(value) {
  return value == null || !Number.isFinite(Number(value)) ? null :
    Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

function clock(total) {
  const n = Math.round(total);
  const two = x => String(x).padStart(2, '0');
  return Math.floor(n / 3600) + ':' + two(Math.floor(n / 60) % 60) + ':' + two(n % 60);
}

function mapActivity(a, details, season, summary) {
  const { bestLap, stats, sessions } = details;
  if (!stats || !Array.isArray(sessions)) fail(502, 'Incomplete session data');
  const duration = seconds(stats.totalTrainingTime);
  return {
    activityId: a.id,
    location: a.location?.name,
    startTime: a.startTime,
    endTime: a.endTime,
    trackLength: a.location?.trackLength,
    bestLap: {
      lapNr: bestLap?.lapNr ?? 0,
      duration: seconds(bestLap?.duration),
      speed: speed(bestLap?.speed?.kph)
    },
    lapCount: stats.lapCount ?? 0,
    totalTrainingTime: duration == null ? null : clock(duration),
    totalTrainingMinutes: duration == null ? null : Math.round(duration) / 60,
    averageSpeed: speed(stats.averageSpeed?.kph),
    averageTime: seconds(stats.averageTime),
    medianTime: seconds(stats.medianTime),
    laps: summary ? [] : sessions.flatMap(s => (s.laps ?? []).map(lap => ({
      lapNr: lap.nr, duration: seconds(lap.duration),
      speed: speed(lap.speed?.kph), startTime: lap.dateTimeStart
    }))),
    season
  };
}

async function activities(action, chipCode, summary, signal) {
  const now = new Date();
  const year = Number(calendar.formatToParts(now).find(p => p.type === 'year').value);
  const byYear = y => yearActivities(chipCode, y, signal);
  const details = id => speedhive('/training/activities/' + id + '/sessions', signal);
  const newest = (a, b) => Date.parse(b.startTime) - Date.parse(a.startTime);
  if (action === 'skater') {
    const latest = (await byYear(year)).sort(newest)[0];
    if (!latest) fail(404, 'No activities this calendar year');
    return details(latest.id);
  }

  const current = action === 'current';
  const type = current ? 'currentSeasonActivities' : 'previousSeasonActivities';
  const start = seasonStart(now) - (current ? 0 : 1);
  const years = start === year ? [start] : [start, start + 1];
  const lists = await Promise.all(years.map(byYear));
  const unique = new Map(lists.flat().map(a => [a.id, a]));
  const rows = [...unique.values()]
    .filter(a => seasonStart(new Date(a.startTime)) === start)
    .sort(newest);

  // Limit concurrent requests and keep the original position of each result.
  let index = 0;
  const data = new Array(rows.length);
  async function worker() {
    while (index < rows.length) {
      const i = index++;
      const a = rows[i];
      data[i] = mapActivity(a, await details(a.id), type, summary);
    }
  }
  await Promise.all(Array.from({ length: Math.min(5, rows.length) }, worker));

  let mostLaps = { lapCount: 0, activityId: 0, lapNr: 0 };
  let fastestLap = { duration: 0, activityId: 0, speed: 0, lapNr: 0 };
  for (const { activityId, bestLap, lapCount } of data) {
    if (lapCount > mostLaps.lapCount) mostLaps = { lapCount, activityId, lapNr: bestLap.lapNr };
    if (bestLap.speed > fastestLap.speed) fastestLap = { ...bestLap, activityId };
  }
  return { data, meta: { total: data.length, chipCode, fastestLap, mostLaps }, type };
}

// Public MeesteRonden feed. Never send a user's chip to the source.
const rinks = new Set(['3930','3279','2838','3111','12','2409','456','2381','2497','1052','2392','2427','1061','2052','2040','2033','2822','3689','304668569']);
const boards = new Map();

function parseBoard(text) {
  const [table, time] = text.trim().split('tttfff');
  const [header, ...lines] = table.split(/<br\s*\/?>/i);
  const total = header.match(/Total=(\d+);/i);
  if (!total) fail(502, 'Unrecognized ranking feed');
  const rows = [];
  for (const line of lines) {
    if (!line.trim()) continue;
    const fields = line.split(';');
    const [rank, chip, laps, name, today] = fields;
    if (fields.length !== 5 || !/^[1-9]\d*$/.test(rank) ||
        !/^[A-Z0-9_-]{1,64}$/i.test(chip) || !/^\d+$/.test(laps) ||
        !/^\d*$/.test(today) || +rank <= (rows.at(-1)?.rank ?? 0) ||
        +laps > (rows.at(-1)?.laps ?? Infinity)) fail(502, 'Invalid ranking row');
    const label = name.replace(/<[^>]*>/g, '').trim().slice(0, 60);
    rows.push({ rank: +rank, chip: chip.toUpperCase(), laps: +laps, today: +today,
      name: label && !label.toUpperCase().includes(chip.toUpperCase()) ? label : 'Rijder ' + rank });
  }
  if (!rows.length && +total[1]) fail(502, 'Ranking unavailable');
  return { rows, total: +total[1], time: /^\d\d?:\d\d$/.test(time) ? time : '' };
}

async function standings(id, mine) {
  if (!rinks.has(id)) return reply(404, { message: 'Unknown rink' });
  if (typeof mine !== 'string' || !/^[A-Z0-9_-]{0,64}$/i.test(mine))
    return reply(400, { message: 'Invalid chip' });
  try {
    let entry = boards.get(id);
    if (!entry || entry.until <= Date.now()) {
      const url = 'https://www.vinksite.com/LapsSubs/MRlaps.php?tid=' + id + '&num=900&tfl=1&acc=0';
      const pending = fetch(url, { redirect: 'error', signal: AbortSignal.timeout(10000) })
        .then(async response => {
          if (!response.ok) fail(502, 'Ranking unavailable');
          return parseBoard(await response.text());
        });
      entry = { pending, until: Date.now() + 300000 };
      boards.set(id, entry);
    }
    const { rows, total, time } = await entry.pending;
    return reply(200, { total, time, rows: rows.map(({ chip, ...row }) =>
      ({ ...row, mine: chip === mine.toUpperCase() })) });
  } catch {
    boards.delete(id);
    return reply(502, { message: 'Ranking unavailable' });
  }
}

export async function main(event = {}, context = {}) {
  const method = String(event.http?.method ?? 'GET').toUpperCase();
  if (method === 'OPTIONS') return reply(204, '');
  if (method !== 'GET') return reply(405, { message: 'Use GET' });
  const path = event.http?.path || '';
  const board = path.match(/^\/?standings\/(\d+)\/?$/);
  if (board) return standings(board[1], event.mine ?? '');
  const route = path.match(/^\/?(skater|current|previous)\/([^/]+)\/?$/);
  let action = event.action;
  let code = event.chipCode;
  if (route) {
    action = route[1];
    try { code = decodeURIComponent(route[2]); }
    catch { return reply(400, { message: 'Invalid URL encoding' }); }
  } else if (path && path !== '/') {
    return reply(404, { message: 'Unknown route' });
  } else if (!action && !code) {
    return reply(200, { service: 'Cadology', routes: ['/skater/:chipCode', '/current/:chipCode', '/previous/:chipCode', '/standings/:rinkId'] });
  }
  if (!['skater', 'current', 'previous'].includes(action) ||
      typeof code !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(code)) {
    return reply(400, { message: 'Invalid action or chipCode' });
  }
  const controller = new AbortController();
  const remaining = context.getRemainingTimeInMillis?.() ?? 60000;
  const timeout = setTimeout(() => controller.abort(), Math.max(1, remaining - 1500));
  try {
    const body = await activities(action, code, String(event.summary) === '1', controller.signal);
    return reply(200, body);
  } catch (error) {
    if (controller.signal.aborted || error.name === 'TimeoutError') {
      return reply(504, { message: 'Speedhive request timed out' });
    }
    if (error.status) return reply(error.status, { message: error.message });
    return reply(502, { message: 'Could not load Speedhive data' });
  } finally {
    clearTimeout(timeout);
    controller.abort();
  }
}
