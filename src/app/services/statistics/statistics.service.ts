import { Injectable } from '@angular/core';
import { CappedLap } from '@components/barchart/barchart.interface';
import type { Lap } from '../../domain/training/activity';
import {
  distanceFromLapCount,
  getBinnedData,
  getCumulatingDistance,
  getCumulatingSeasonDistance,
} from '../../domain/training/statistics';

@Injectable({
  providedIn: 'root',
})
export class StatisticsService {
  readonly distanceFromLapCount = distanceFromLapCount;
  readonly getBinnedData = getBinnedData;
  readonly getCumulatingDistance = getCumulatingDistance;
  readonly getCumulatingSeasonDistance = getCumulatingSeasonDistance;

  public formattedTime(totalTrainingTime: string | undefined) {
    if (!totalTrainingTime) {
      return ['0', 'uur'];
    }
    const time = totalTrainingTime?.split('.')[0];
    const numberOfColons = time?.split(':').length;
    return numberOfColons === 2 ? [time, 'minuten'] : [time, 'uur'];
  }

  public prepareLapData(
    laps: Lap[],
    yScaleMax: number,
    type: 'speed' | 'lapTime',
    progressiveDelta = 0,
  ): CappedLap[] {
    const twoDecimal = (v: number) => Math.round(v * 100) / 100;

    let rollingSumSpeed = 0;
    let rollingSumLapTime = 0;

    // Process data, storing both capped and original values
    const lapData = laps.map((l, index) => {
      const speed = twoDecimal(l.speed);
      const lapTime = l.duration;

      rollingSumSpeed += speed;
      rollingSumLapTime += lapTime;

      const rollingAvgSpeed = twoDecimal(rollingSumSpeed / (index + 1));
      const rollingAvgLapTime = twoDecimal(rollingSumLapTime / (index + 1));

      const originalValue = type === 'speed' ? speed : lapTime;
      const isCapped = originalValue > yScaleMax;
      const isProgressive =
        index > 0 &&
        laps[index].speed + progressiveDelta > laps[index - 1].speed;

      return {
        isCapped,
        isProgressive,
        lapTime,
        name: `${index + 1}`,
        originalValue, // Uncapped value for display
        rollingAvgLapTime,
        rollingAvgSpeed,
        seq: index,
        speed,
        value: Math.min(originalValue, yScaleMax), // Capped value for display
      };
    });

    return lapData;
  }

  public identifyProgressiveStreak(laps: CappedLap[]) {
    const { longestStreak } = laps.reduce<{
      currentStreak: { value: number; laps: CappedLap[] };
      longestStreak: { value: number; laps: CappedLap[] };
    }>(
      (acc, lap) => {
        if (lap.isProgressive) {
          acc.currentStreak.laps.push(lap);
          acc.currentStreak.value += 1;

          if (acc.currentStreak.value > acc.longestStreak.value) {
            acc.longestStreak = { ...acc.currentStreak };
          }
        } else {
          acc.currentStreak = { value: 0, laps: [] };
        }
        return acc;
      },
      {
        currentStreak: { value: 0, laps: [] },
        longestStreak: { value: 0, laps: [] },
      },
    );

    if (!longestStreak.laps.length) return [];
    // Prepend the first lap of the longest streak to the lapIds array for display
    const firstStreakLapId = longestStreak.laps[0].seq - 1;
    const firstStreakLap =
      laps.find((l) => l.seq === firstStreakLapId) || ({} as CappedLap);

    return [firstStreakLap, longestStreak.laps].flat();
  }
}
