import type { Activity, Lap } from './activity';

export function valid(n: number) {
  return Number.isFinite(n) && n > 0;
}
export function metres(a: Activity) {
  return valid(a.trackLength) &&
    Number.isSafeInteger(a.lapCount) &&
    valid(a.lapCount)
    ? a.lapCount * a.trackLength
    : 0;
}
export function num(n: number, d = 1) {
  return Number.isFinite(n) ? n.toFixed(d).replace('.', ',') : '–';
}
export function clock(seconds: number, precision = 3) {
  if (!valid(seconds)) return '–';
  const factor = 10 ** precision,
    ticks = Math.round(seconds * factor);
  const whole = Math.floor(ticks / factor);
  const fraction = precision
    ? ',' + String(ticks % factor).padStart(precision, '0')
    : '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    (whole >= 3600
      ? Math.floor(whole / 3600) + ':' + pad(Math.floor(whole / 60) % 60) + ':'
      : whole >= 60
        ? Math.floor(whole / 60) + ':'
        : '') +
    (whole >= 60 ? pad(whole % 60) : whole) +
    fraction
  );
}
export function median(values: number[]) {
  const sorted = values.filter(valid).sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length
    ? (sorted[mid] + sorted[Math.floor((sorted.length - 1) / 2)]) / 2
    : 0;
}
export function speed(l: Lap, track: number) {
  return valid(l.speed)
    ? l.speed
    : valid(track) && valid(l.duration)
      ? (3.6 * track) / l.duration
      : 0;
}

export const distances = [500, 1000, 1500, 3000, 5000, 10000];
export const periods = [1800, 3600];
export interface Effort {
  /** Seconds for timed efforts, laps for lap targets, otherwise metres. */
  target: number;
  timed: boolean;
  lapTarget?: boolean;
  /** Metres for timed efforts, otherwise seconds. */
  value: number;
  estimated: boolean;
  start: number;
  end: number;
  activity: Activity;
}
export function consecutive(prev: Lap, next: Lap) {
  const dt = (Date.parse(next.startTime) - Date.parse(prev.startTime)) / 1000;
  return (
    next.lapNr === prev.lapNr + 1 &&
    (!Number.isFinite(dt) || Math.abs(dt - prev.duration) < 1)
  );
}

// Prefix sums and a moving right edge keep each target linear in the lap count.
// With constant speed inside each lap the optimum touches a lap boundary at one end.
export function efforts(a: Activity, laps = a.laps): Effort[] {
  if (!valid(a.trackLength)) return [];
  const best = new Map<number, Effort>();
  let first = 0;
  while (first < laps.length) {
    if (!valid(laps[first].duration)) {
      first++;
      continue;
    }
    let end = first + 1;
    while (
      end < laps.length &&
      valid(laps[end].duration) &&
      consecutive(laps[end - 1], laps[end])
    )
      end++;
    for (const reverse of [false, true]) {
      const n = end - first;
      const sums = [0];
      for (let i = 0; i < n; i++)
        sums.push(
          sums[i] +
            Math.round(laps[reverse ? end - 1 - i : first + i].duration * 1000),
        );
      for (const timed of [false, true]) {
        for (const target of timed ? periods : distances) {
          const key = timed ? -target : target;
          const size = timed ? target * 1000 : target / a.trackLength;
          let j = 1;
          for (let i = 0; i < n; i++) {
            j = Math.max(i + 1, j);
            if (timed) {
              while (j <= n && sums[j] - sums[i] < size) j++;
            } else j = i + Math.ceil(size);
            if (j > n) break;
            const last = sums[j] - sums[j - 1];
            const fraction = timed
              ? (size - (sums[j - 1] - sums[i])) / last
              : size - (j - i - 1);
            const estimated = Math.abs(1 - fraction) > 1e-8;
            const value = timed
              ? (j - i - 1 + fraction) * a.trackLength
              : (sums[j - 1] - sums[i] + fraction * last) / 1000;
            const prev = best.get(key);
            if (prev && (timed ? prev.value >= value : prev.value <= value))
              continue;
            best.set(key, {
              target,
              timed,
              value,
              estimated,
              activity: a,
              start: reverse ? end - j : first + i,
              end: reverse ? end - 1 - i : first + j - 1,
            });
          }
        }
      }
    }
    first = end;
  }
  return [...best.values()].sort(
    (a, b) => Number(a.timed) - Number(b.timed) || a.target - b.target,
  );
}
export function effortKey(e: Effort) {
  return e.lapTarget
    ? 'laps:' + e.activity.trackLength + ':' + e.target
    : (e.timed ? 'time:' : 'distance:') + e.target;
}
export function winners(all: Effort[]) {
  const result = new Map<string, Effort>();
  for (const e of all) {
    const key = effortKey(e),
      old = result.get(key);
    if (!old || (e.timed ? e.value > old.value : e.value < old.value))
      result.set(key, e);
  }
  return [...result.values()].sort(
    (a, b) => Number(a.timed) - Number(b.timed) || a.target - b.target,
  );
}

export const labels = [
  'Inrijden',
  'Duurblok',
  'Interval',
  'Versnelling',
  'Herstel',
  'Pauze',
  'Uitrijden',
] as const;
export type Label = (typeof labels)[number];
export interface Block {
  start: number;
  end: number;
  label: Label;
}
export function detect(laps: Lap[]): Block[] {
  const pace = median(laps.map((l) => l.duration));
  const blocks: Block[] = [];
  for (let i = 0; i < laps.length; i++) {
    const t = laps[i].duration;
    const label: Label =
      !valid(t) || t >= pace * 1.65
        ? 'Pauze'
        : t > pace * 1.1
          ? 'Herstel'
          : t < pace * 0.94
            ? 'Interval'
            : 'Duurblok';
    const last = blocks.at(-1);
    if (last?.label === label && consecutive(laps[i - 1], laps[i]))
      last.end = i;
    else blocks.push({ start: i, end: i, label });
  }
  for (const b of blocks) {
    if (b.label === 'Herstel' && b.start === 0) b.label = 'Inrijden';
    else if (b.label === 'Herstel' && b.end === laps.length - 1)
      b.label = 'Uitrijden';
    else if (b.label === 'Interval' && b.start === b.end)
      b.label = 'Versnelling';
  }
  return blocks;
}
export function replaceRange(
  blocks: Block[],
  start: number,
  end: number,
  label: Label,
) {
  const result: Block[] = [];
  for (const b of blocks) {
    if (b.end < start || b.start > end) {
      result.push(b);
      continue;
    }
    if (b.start < start) result.push({ ...b, end: start - 1 });
    if (b.end > end) result.push({ ...b, start: end + 1 });
  }
  return [...result, { start, end, label }].sort((a, b) => a.start - b.start);
}
export function analyse(laps: Lap[]) {
  const times = laps.map((l) => l.duration).filter(valid);
  const total = times.reduce((sum, t) => sum + t, 0);
  const mean = times.length ? total / times.length : 0;
  const deviation = mean
    ? Math.sqrt(times.reduce((s, t) => s + (t - mean) ** 2, 0) / times.length)
    : 0;
  let fastest = -1,
    run = 0,
    longest = 0,
    runEnd = 0;
  laps.forEach((l, i) => {
    if (
      valid(l.duration) &&
      (fastest < 0 || l.duration < laps[fastest].duration)
    )
      fastest = i;
    run = valid(l.duration)
      ? i &&
        valid(laps[i - 1].duration) &&
        consecutive(laps[i - 1], l) &&
        l.duration < laps[i - 1].duration
        ? run + 1
        : 1
      : 0;
    if (run > longest) {
      longest = run;
      runEnd = i;
    }
  });
  return {
    total,
    mean,
    deviation,
    fastest,
    longest,
    runEnd,
    complete: times.length === laps.length && times.length > 0,
  };
}

const localDate = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Amsterdam',
});
export function day(a: Activity) {
  return localDate.format(new Date(a.startTime));
}
export function seasonYear(date = new Date()) {
  const iso = localDate.format(date);
  return +iso.slice(0, 4) - (+iso.slice(5, 7) < 7 ? 1 : 0);
}
/** Distances (including monthly totals) are in metres, duration in seconds. */
export function seasonSummary(rows: Activity[]) {
  const months = Array<number>(12).fill(0);
  let distance = 0,
    seconds = 0,
    laps = 0,
    missing = 0;
  for (const a of rows) {
    const m = metres(a);
    months[(+day(a).slice(5, 7) + 5) % 12] += m;
    distance += m;
    if (
      !valid(a.trackLength) ||
      !Number.isSafeInteger(a.lapCount) ||
      a.lapCount < 0
    )
      missing++;
    if (Number.isSafeInteger(a.lapCount) && valid(a.lapCount))
      laps += a.lapCount;
    seconds += (a.totalTrainingMinutes || 0) * 60;
  }
  return { months, distance, seconds, laps, missing, count: rows.length };
}
