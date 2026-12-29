import type { Activity, Lap } from './activity';

interface Bin {
  bin: number;
  count: number;
  normalizedCount: number;
}

/** Bins are in seconds. normalizedCount is a percentage of all input laps. */
export function getBinnedData(
  data: number[],
  binStart = 24,
  binEnd = 60,
  binWidth = 1,
): Bin[] {
  const bins: Bin[] = [];
  const totalCount = data.length;

  for (let i = binStart; i < binEnd; i += binWidth) {
    bins.push({ bin: i, count: 0, normalizedCount: 0 });
  }

  for (const value of data) {
    const binIndex = Math.floor((value - binStart) / binWidth);
    if (binIndex >= 0 && binIndex < bins.length) {
      bins[binIndex].count++;
    }
  }

  for (const bin of bins) {
    const normalizedCount = totalCount ? bin.count / totalCount : 0;
    // Round to 1 decimal place
    const roundedNormalizedCount = Math.round(normalizedCount * 1000) / 10;
    bin.normalizedCount = roundedNormalizedCount;
  }

  return bins;
}

/** Cumulative kilometres by Unix timestamp in milliseconds. */
export function getCumulatingDistance(
  laps: Lap[],
  trackLength: number,
): { time: number; cumulativeDistance: number }[] {
  let cumulativeDistance = 0;

  const quantifiedLaps = laps.map((lap) => {
    return { ...lap, startTime: new Date(lap.startTime).getTime() };
  });

  return quantifiedLaps
    .sort((a, b) => a.startTime - b.startTime)
    .map((lap) => {
      cumulativeDistance += distanceFromLapCount(1, trackLength);
      return {
        time: lap.startTime,
        cumulativeDistance: Math.round(cumulativeDistance * 100) / 100,
      };
    });
}

/** Cumulative kilometres, laps and training minutes by session start. */
export function getCumulatingSeasonDistance(season: Activity[]) {
  let cumulativeDistance = 0;
  let cumulativeLapCount = 0;
  let cumulativeTrainingMinutes = 0;

  const quantifiedSeason = season.map((activity) => {
    return { ...activity, time: new Date(activity.startTime).getTime() };
  });

  return quantifiedSeason
    .sort((a, b) => a.time - b.time)
    .map((activity) => {
      cumulativeDistance += distanceFromLapCount(
        activity.lapCount,
        activity.trackLength,
      );
      cumulativeLapCount += activity.lapCount;
      cumulativeTrainingMinutes += activity.totalTrainingMinutes;

      return {
        time: activity.time,
        cumulativeDistance,
        cumulativeLapCount,
        startTime: activity.startTime,
        lapCount: activity.lapCount,
        cumulativeTrainingMinutes,
      };
    });
}

/** Converts lap count and rink length in metres to kilometres. */
export function distanceFromLapCount(lapCount: number, trackLength: number) {
  return Number.isFinite(trackLength) && trackLength > 0
    ? (trackLength * lapCount) / 1000
    : 0;
}
