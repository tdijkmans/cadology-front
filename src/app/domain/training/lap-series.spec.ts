import { lapSeries } from './lap-series';
import { trainingBlocks } from './progress';
import { ride } from './training.fixture';

describe('Lap series', () => {
  it('keeps the fastest active lap and five-lap average in both units', () => {
    const activity = ride(3, [100, 30, 30, 30, 30, 29]);
    const blocks = trainingBlocks(activity);
    const times = lapSeries(activity, blocks, 's');
    expect(times).toMatchObject({ mean: 29.8, count: 5, fastest: 5 });
    expect(times.smooth).toEqual([null, null, null, null, null, 29.8]);
    const speeds = lapSeries(activity, blocks, 'km/u');
    expect(speeds.smooth[5]).toBeCloseTo((48 * 4 + 1440 / 29) / 5);
  });
});
