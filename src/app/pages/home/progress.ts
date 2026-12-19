import type { Activity, Lap } from '@services/dataservice/data.interface';
import {
  type Block,
  type Effort,
  consecutive,
  day,
  detect,
  metres,
  valid,
} from './analysis';

export function trainingBlocks(a: Activity, saved?: Block[]) {
  if (
    saved?.at(-1)?.end === a.laps.length - 1 &&
    saved.every(
      (b, i) =>
        Number.isInteger(b.end) &&
        b.end >= b.start &&
        b.start === (i === 0 ? 0 : saved[i - 1].end + 1),
    )
  )
    return saved;
  return detect(a.laps);
}

// Keep original indices so that selections and manual corrections still point to
// exactly the same laps. A zero value breaks a run, it never reduces its time.
export function activeLaps(a: Activity, blocks: Block[]) {
  const laps = a.laps.slice();
  for (const b of blocks) {
    if (b.label !== 'Pauze') continue;
    for (let i = b.start; i <= b.end; i++) {
      laps[i] = { ...laps[i], duration: 0, speed: 0 };
    }
  }
  return laps;
}

export function windows(laps: Lap[], size: number) {
  let total = 0,
    run = 0;
  return laps.map((lap, i) => {
    if (!valid(lap.duration) || (i > 0 && !consecutive(laps[i - 1], lap))) {
      total = 0;
      run = 0;
    }
    if (!valid(lap.duration)) return null;
    total += Math.round(lap.duration * 1000);
    run++;
    if (run > size) total -= Math.round(laps[i - size].duration * 1000);
    return run >= size ? total / 1000 : null;
  });
}

export function lapBests(activity: Activity, active: Lap[]): Effort[] {
  const results: Effort[] = [];
  if (!valid(activity.trackLength)) return results;
  for (const size of [1, 5, 10, 25, 50]) {
    if (size > active.length) break;
    let best: Effort | undefined;
    for (const [end, value] of windows(active, size).entries()) {
      if (value !== null && (!best || value < best.value)) {
        best = {
          activity,
          start: end + 1 - size,
          end,
          target: size,
          value,
          timed: false,
          estimated: false,
          lapTarget: true,
        };
      }
    }
    if (best) results.push(best);
  }
  return results;
}

export function hasTimes(a: Activity) {
  return (
    a.laps.length > 0 &&
    a.lapCount === a.laps.length &&
    a.laps.every((l) => valid(l.duration))
  );
}
export function comparable(a: Activity, rows: Activity[]) {
  if (!valid(a.trackLength) || !a.location || a.location === 'Onbekende baan')
    return [];
  return rows
    .filter(
      (r) =>
        r.location === a.location &&
        r.trackLength === a.trackLength &&
        +new Date(r.startTime) < +new Date(a.startTime),
    )
    .sort((a, b) => +new Date(b.startTime) - +new Date(a.startTime));
}
export function compareRides(
  a: Activity,
  b: Activity,
  active: Lap[],
  before: Lap[],
) {
  if (!comparable(a, [b]).length || !hasTimes(a) || !hasTimes(b)) return null;
  const stats = (laps: Lap[]) => {
    const values = laps.map((l) => l.duration).filter(valid);
    return {
      count: values.length,
      mean: values.reduce((sum, t) => sum + t, 0) / values.length,
      best: Math.min(...values),
    };
  };
  const here = stats(active),
    there = stats(before);
  return here.count && there.count
    ? {
        here,
        there,
        mean: here.mean - there.mean,
        best: here.best - there.best,
      }
    : null;
}

export function weekOf(a: Activity) {
  const monday = new Date(day(a));
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
  return monday.toISOString().slice(0, 10);
}

export function distanceBests(rows: Activity[]) {
  const weeks = new Map<
    string,
    { start: string; distance: number; rides: Activity[] }
  >();
  let longest = 0,
    best = 0;
  for (const a of rows) {
    const distance = metres(a);
    if (!valid(distance)) continue;
    longest = Math.max(longest, distance);
    const start = weekOf(a);
    const week = weeks.get(start) ?? { start, distance: 0, rides: [] };
    week.rides.push(a);
    week.distance += distance;
    weeks.set(start, week);
    best = Math.max(best, week.distance);
  }
  return {
    longest: rows.filter((a) => longest > 0 && metres(a) === longest),
    weeks: [...weeks.values()].filter((w) => w.distance === best),
  };
}
