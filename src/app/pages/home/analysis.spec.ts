import type { Activity } from '@services/dataservice/data.interface';
import {
  analyse,
  clock,
  detect,
  efforts,
  metres,
  replaceRange,
  seasonSummary,
  seasonYear,
  winners,
} from './analysis';

function ride(trackLength: number, times: number[]): Activity {
  let t = Date.parse('2026-07-01T10:00:00Z');
  const laps = times.map((duration, i) => {
    const startTime = new Date(t).toISOString();
    t += duration * 1000;
    return { lapNr: i + 1, duration, speed: 30, startTime };
  });
  return {
    trackLength,
    laps,
    lapCount: times.length,
    startTime: new Date('2026-06-30T22:00:00Z'),
    totalTrainingMinutes: 2,
  } as Activity;
}
describe('Skating analysis', () => {
  it('uses the length of each rink, without inventing unknown distances', () => {
    const leiden = ride(250, Array(121).fill(30));
    expect(metres(leiden)).toBe(30250);
    const totals = seasonSummary([leiden, ride(400, [34]), ride(0, [30])]);
    expect(totals.distance).toBe(30650);
    expect(totals.months[0]).toBe(30650);
    expect(totals.missing).toBe(1);
    expect(efforts(ride(0, [20, 24]))).toEqual([]);
  });
  it('respects the July boundary in Amsterdam', () => {
    expect(seasonYear(new Date('2026-06-30T21:59:59Z'))).toBe(2025);
    expect(seasonYear(new Date('2026-06-30T22:00:00Z'))).toBe(2026);
  });
  it('finds the fastest complete consecutive kilometre and tracks its source', () => {
    const rows = efforts(ride(250, [52, 28.351, 27.975, 28.328, 28.452, 45]));
    expect(rows.find((e) => e.target === 1000)).toMatchObject({
      value: 113.106,
      start: 1,
      end: 4,
      estimated: false,
    });
  });
  it('checks both ends for partial laps', () => {
    expect(efforts(ride(400, [48, 32]))[0]).toMatchObject({
      target: 500,
      value: 44,
      estimated: true,
    });
    expect(efforts(ride(400, [32, 48]))[0].value).toBe(44);
    expect(efforts(ride(400, [32]))).toEqual([]);
  });
  it('does not bridge missed detections, invalid laps or time gaps', () => {
    const a = ride(250, [30, 31]);
    a.laps[1].lapNr = 3;
    expect(efforts(a)).toEqual([]);
    a.laps[1].lapNr = 2;
    a.laps[1].startTime = '2026-07-01T10:04:00Z';
    expect(efforts(a)).toEqual([]);
    expect(efforts(ride(250, [30, 0, 31]))).toEqual([]);
  });
  it('maximises distance over time and minimises time over distance', () => {
    const all = winners(
      [30, 31].flatMap((t) => efforts(ride(250, Array(120).fill(t)))),
    );
    expect(all.find((e) => e.target === 1800)).toMatchObject({
      value: 15000,
      estimated: false,
    });
    expect(all.find((e) => e.target === 3600)?.value).toBe(30000);
    expect(all.find((e) => e.target === 10000)?.value).toBe(1200);
    expect(clock(59.9998)).toBe('1:00,000');
  });
  it('identifies pauses and preserves untouched ranges when editing', () => {
    const blocks = detect(
      ride(250, [45, 30, 30, 30, 27, 27, 30, 70, 30, 40]).laps,
    );
    expect(blocks.map((b) => b.label)).toEqual([
      'Inrijden',
      'Duurblok',
      'Interval',
      'Duurblok',
      'Pauze',
      'Duurblok',
      'Uitrijden',
    ]);
    const edited = replaceRange(blocks, 2, 4, 'Versnelling');
    expect(edited[2]).toEqual({ start: 2, end: 4, label: 'Versnelling' });
    expect(
      edited.flatMap((b) =>
        Array.from({ length: b.end - b.start + 1 }, (_, i) => b.start + i),
      ),
    ).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(analyse(ride(250, [32, 31, 30, 36]).laps)).toMatchObject({
      fastest: 2,
      longest: 3,
      runEnd: 2,
    });
  });
});
