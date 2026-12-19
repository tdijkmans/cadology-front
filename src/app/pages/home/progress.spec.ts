import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import type { Activity } from '@services/dataservice/data.interface';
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
import { SeasonGoal, goalProgress } from './season-goal';
import { LapChart } from './lap-chart';

function ride(
  id: number,
  times: number[],
  start = '2026-07-06T09:00:00Z',
  trackLength = 400,
  location = 'Haarlem',
) {
  let time = Date.parse(start);
  return {
    activityId: id,
    startTime: new Date(time),
    trackLength,
    location,
    lapCount: times.length,
    laps: times.map((duration, i) => {
      const startTime = new Date(time).toISOString();
      time += duration * 1000;
      return { duration, startTime, lapNr: i + 1, speed: 0 };
    }),
  } as Activity;
}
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
  it('renders the chart with an active average, fastest lap and moving average after a rest', () => {
    const a = ride(3, [100, 30, 30, 30, 30, 29]);
    const fixture = TestBed.createComponent(LapChart);
    for (const [name, value] of Object.entries({
      activity: a,
      blocks: trainingBlocks(a),
      cursor: 5,
      range: [0, 0],
    }))
      fixture.componentRef.setInput(name, value);
    fixture.detectChanges();
    const chart = fixture.componentInstance;
    expect(chart.plot()).toMatchObject({ mean: 29.8, count: 5, fastest: 5 });
    expect(chart.plot()?.smooth).toEqual([null, null, null, null, null, 29.8]);
    chart.rolling.set(true);
    chart.large.set(true);
    fixture.detectChanges();
    expect(
      fixture.nativeElement.querySelector('.enlarged input[type=range]'),
    ).toBeTruthy();
    chart.mode.set('Snelheid');
    expect(chart.plot()?.unit).toBe('km/u');
    expect(chart.plot()?.smooth[5]).toBeGreaterThan(48);
  });
});
describe('Season goals', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });
  function mount() {
    const f = TestBed.createComponent(SeasonGoal);
    for (const [key, value] of Object.entries({
      code: 'A',
      year: 2026,
      distance: 100000,
    }))
      f.componentRef.setInput(key, value);
    f.detectChanges();
    return f;
  }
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
  it('edits, isolates and removes the local goal by season and transponder', () => {
    const f = mount(),
      c = f.componentInstance;
    c.write(50);
    c.write(100);
    f.detectChanges();
    expect(f.nativeElement.textContent).toContain('Doel gehaald');
    f.componentRef.setInput('code', 'B');
    f.detectChanges();
    expect(c.goal()).toBe(0);
    c.write(200);
    f.componentRef.setInput('year', 2027);
    f.detectChanges();
    expect(c.goal()).toBe(0);
    f.componentRef.setInput('code', 'A');
    f.componentRef.setInput('year', 2026);
    f.detectChanges();
    expect(c.goal()).toBe(100);
    c.write(0);
    expect(localStorage.getItem('cad.goal.A.2026')).toBeNull();
    expect(localStorage.getItem('cad.goal.B.2026')).toBe('200');
  });
  it('reports refused writes and keeps the previous value', () => {
    const c = mount().componentInstance;
    c.write(100);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw Error('disabled');
    });
    c.write(250);
    expect(c.error()).toContain('niet opgeslagen');
    expect(c.goal()).toBe(100);
  });
  it('can render when storage is inaccessible', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw Error('disabled');
    });
    const f = mount();
    expect(f.nativeElement.textContent).toContain('geblokkeerd');
  });
});
