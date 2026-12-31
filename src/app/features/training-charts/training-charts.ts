import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { Activity } from '../../domain/training/activity';
import { getCumulatingDistance, getCumulatingSeasonDistance, getBinnedData } from '../../domain/training/statistics';
import { SeriesChart, type ChartSeries, numberLabel } from '../../components/series-chart/series-chart';

const time = new Intl.DateTimeFormat('nl-NL', { timeZone: 'Europe/Amsterdam', hour: '2-digit', minute: '2-digit' });
const day = new Intl.DateTimeFormat('nl-NL', { timeZone: 'UTC', day: 'numeric', month: 'short' });
const amsterdamDay = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Amsterdam',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

@Component({
  selector: 'cad-training-charts',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SeriesChart],
  templateUrl: './training-charts.html',
})
export class TrainingCharts {
  readonly mode = input.required<'ride' | 'seasons' | 'distribution'>();
  readonly activity = input<Activity>();
  readonly current = input<Activity[]>([]);
  readonly previous = input<Activity[]>([]);
  readonly xLabel = computed(() =>
    this.mode() === 'distribution'
      ? (x: number) => numberLabel(x) + ' s'
      : this.mode() === 'ride'
        ? (x: number) => time.format(x)
        : (x: number) => day.format(x),
  );
  readonly series = computed<ChartSeries[]>(() => {
    const ride = this.activity();
    if (this.mode() === 'ride') {
      return ride
        ? [
            {
              name: 'Afstand per ronde',
              color: 0,
              points: getCumulatingDistance(ride.laps, ride.trackLength)
                .filter((p) => Number.isFinite(p.time))
                .map((p) => [p.time, p.cumulativeDistance]),
            },
          ]
        : [];
    }
    const seasons = [
      { name: 'Huidig seizoen', rides: this.current(), color: 0 },
      { name: 'Vorig seizoen', rides: this.previous(), color: 1 },
    ];
    if (this.mode() === 'distribution') {
      return [...(ride ? [{ name: 'Laatste training', rides: [ride], color: 2 }] : []), ...seasons].flatMap(
        ({ name, rides, color }) => {
          const times = rides.flatMap((r) => r.laps.map((l) => l.duration)).filter((t) => t > 0 && Number.isFinite(t));
          return times.length
            ? [{ name, color, points: getBinnedData(times).map((b) => [b.bin, b.normalizedCount] as const) }]
            : [];
        },
      );
    }
    return seasons.map(({ name, rides, color }) => ({
      name,
      color,
      points: getCumulatingSeasonDistance(rides.filter((r) => r.trackLength > 0))
        .filter((p) => Number.isFinite(p.time))
        .map((p) => {
          // Plot both seasons on one July–June axis, including February 29.
          const [, month, date] = amsterdamDay.format(p.time).split('-').map(Number);
          return [Date.UTC(month >= 7 ? 1999 : 2000, month - 1, date), p.cumulativeDistance];
        }),
    }));
  });
}
