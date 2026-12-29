import { efforts, replaceRange, winners, seasonSummary } from './analysis';
import {
  activeLaps,
  trainingBlocks,
  windows,
  lapBests,
  comparable,
  compareRides,
  distanceBests,
  weekOf,
} from './progress';
import { goalProgress } from './season-goal';
import { ride } from './training.fixture';

describe('Personal progress', () => {
  it('finds exact, consecutive windows and keeps tied performances and track lengths distinct', () => {
    const a = ride(1, [42, ...Array(50).fill(40)]);
    const series = lapBests(a, a.laps);
    expect(series.map((e) => e.value)).toEqual([40, 200, 400, 1000, 2000]);
    expect(series.every((e) => e.start === 1)).toBe(true);
    const b = { ...a, activityId: 2 };
    const c = { ...a, trackLength: 250 };
    const best = winners([
      ...series,
      ...lapBests(b, b.laps),
      ...lapBests(c, c.laps),
    ]);
    expect(best.length).toBe(10);
    expect(best[0].activity).toBe(a);
    expect(lapBests({ ...a, trackLength: 0 }, a.laps)).toEqual([]);
  });
  it('honours edits and never crosses missing, invalid or paused laps', () => {
    const a = ride(1, [30, 30, 30, 30, 30, 30, 30]);
    const manual = replaceRange(trainingBlocks(a), 3, 3, 'Pauze');
    const active = activeLaps(a, trainingBlocks(a, manual));
    expect(windows(active, 5).every((n) => n === null)).toBe(true);
    expect(efforts(a, active).some((e) => e.target === 1500)).toBe(false);
    expect(windows(a.laps, 5)[4]).toBe(150);
    a.laps[3].lapNr = 50;
    expect(windows(a.laps, 5).every((n) => n === null)).toBe(true);
    expect(windows(ride(2, [1, 1, 0, 1, 1]).laps, 5)[4]).toBeNull();
    a.laps[3].lapNr = 4;
    a.laps[3].startTime = '2026-07-06T10:00:00Z';
    expect(windows(a.laps, 5).every((n) => n === null)).toBe(true);
  });
  it('compares valid earlier rides on the same rink and ignores summaries for time differences', () => {
    const a = ride(1, [32, 28, 120]);
    const b = ride(2, [33, 31], '2026-07-06T08:00:00Z');
    expect(
      comparable(a, [
        a,
        { ...b, trackLength: 250 },
        { ...b, location: 'Leiden' },
        b,
      ]),
    ).toEqual([b]);
    expect(comparable({ ...a, trackLength: 0 }, [b])).toEqual([]);
    expect(
      compareRides(a, b, activeLaps(a, trainingBlocks(a)), b.laps),
    ).toMatchObject({ mean: -2, best: -3, here: { count: 2 } });
    expect(compareRides(a, { ...b, laps: [] }, a.laps, [])).toBeNull();
    expect(compareRides(a, { ...b, lapCount: 4 }, a.laps, b.laps)).toBeNull();
    expect(compareRides(a, b, [], [])).toBeNull();
  });
  it('uses Amsterdam Monday and keeps loaded totals on partial weeks and summaries', () => {
    const sun = ride(1, [40], '2026-07-05T21:59:59Z');
    const mon = ride(2, [30, 31], '2026-07-05T22:00:00Z');
    const summary = { ...mon, laps: [] };
    expect(weekOf(sun)).toBe('2026-06-29');
    expect(weekOf(mon)).toBe('2026-07-06');
    const all = [sun, summary, { ...sun, trackLength: 0 }];
    expect(distanceBests(all).longest).toEqual([summary]);
    expect(distanceBests(all).weeks[0].distance).toBe(800);
    expect(seasonSummary(all).distance).toBe(1200);
    expect(distanceBests([])).toEqual({ weeks: [], longest: [] });
  });
});

describe('Season goal progress', () => {
  it('handles exact and exceeded goals, without rounding up too early', () => {
    expect(goalProgress(99999, 100)).toMatchObject({
      percent: 99,
      remaining: 1,
      milestone: 75,
    });
    expect(goalProgress(100000, 100)).toMatchObject({
      percent: 100,
      remaining: 0,
      extra: 0,
    });
    expect(goalProgress(125000, 100)).toMatchObject({
      percent: 125,
      extra: 25000,
    });
    expect(goalProgress(0, 0)).toBeNull();
  });
});
