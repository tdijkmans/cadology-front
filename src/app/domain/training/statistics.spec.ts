import {
  getBinnedData,
  getCumulatingDistance,
  getCumulatingSeasonDistance,
} from './statistics';
import { ride } from './training.fixture';

describe('Training statistics', () => {
  it('keeps histogram points at zero while a season has no laps', () => {
    const bins = getBinnedData([]);
    expect(bins).toHaveLength(36);
    expect(bins.every((bin) => bin.normalizedCount === 0)).toBe(true);
  });

  it('accumulates kilometres in chronological order using each rink length', () => {
    const first = { ...ride(1, [30, 30]), totalTrainingMinutes: 1 };
    const second = {
      ...ride(2, [25], '2026-07-07T09:00:00Z', 250),
      totalTrainingMinutes: 2,
    };
    expect(
      getCumulatingSeasonDistance([second, first]).map((row) => [
        row.cumulativeDistance,
        row.cumulativeLapCount,
        row.cumulativeTrainingMinutes,
      ]),
    ).toEqual([
      [0.8, 2, 1],
      [1.05, 3, 3],
    ]);
    expect(
      getCumulatingDistance(first.laps.slice().reverse(), 400).map(
        (row) => row.cumulativeDistance,
      ),
    ).toEqual([0.4, 0.8]);
  });
});
