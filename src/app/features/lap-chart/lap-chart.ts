import { ChangeDetectionStrategy, Component, computed, input, model, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TuiButton, TuiTitle } from '@taiga-ui/core';
import { TuiSlider } from '@taiga-ui/core';
import type { Activity } from '../../domain/training/activity';
import { lapSeries } from '../../domain/training/lap-series';
import { type Block, consecutive, median, num, speed, valid } from '../../domain/training/analysis';
import { SeriesChart, type ChartSeries } from '../../components/series-chart/series-chart';

@Component({
  selector: 'cad-lap-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, SeriesChart, TuiButton, TuiTitle, TuiSlider],
  templateUrl: './lap-chart.html',
  styleUrl: './lap-chart.scss',
})
export class LapChart {
  readonly activity = input.required<Activity>();
  readonly blocks = input.required<Block[]>();
  readonly cursor = model.required<number>();
  readonly range = input.required<[number, number]>();
  readonly mode = signal('Tijd');
  readonly large = signal(false);
  readonly rolling = signal(false);
  readonly full = signal(false);
  readonly num = num;
  readonly lap = computed(() => this.activity().laps[this.cursor()]);
  readonly velocity = computed(() => (this.lap() ? speed(this.lap(), this.activity().trackLength) : NaN));
  readonly block = computed(() => this.blocks().find((b) => b.start <= this.cursor() && b.end >= this.cursor())?.label);
  readonly plot = computed(() => {
    const ride = this.activity(),
      unit = this.mode() === 'Tijd' ? 's' : 'km/u';
    const data = lapSeries(ride, this.blocks(), unit);
    const clean = data.values.filter(valid);
    if (!clean.length) return null;
    const bottom = Math.max(0, Math.min(...clean) - 0.5);
    const peak = Math.max(...clean) + 0.5;
    const top = this.full()
      ? peak
      : Math.min(peak, Math.max(median(clean) * 1.35 + 0.5, valid(data.mean) ? data.mean + 0.5 : 0));
    const bounds = { left: 0, right: Math.max(1, ride.laps.length - 1), bottom, top };
    return { ...data, unit, bounds, clipped: clean.filter((x) => x > top).length };
  });
  readonly lapLabel = (i: number) => 'R' + (this.activity().laps[Math.round(i)]?.lapNr ?? '');
  readonly series = computed<ChartSeries[]>(() => {
    const plot = this.plot(),
      ride = this.activity();
    if (!plot) return [];
    const result: ChartSeries[] = [];
    const append = (name: string, color: number, values: readonly (number | null)[]) => {
      let segment: ChartSeries | undefined;
      values.forEach((v, i) => {
        if (v === null || !valid(v)) {
          segment = undefined;
          return;
        }
        if (!segment || !consecutive(ride.laps[i - 1], ride.laps[i])) {
          segment = { name, color, points: [] };
          result.push(segment);
        }
        segment.points.push([i, Math.min(plot.bounds.top, v)]);
      });
    };
    append(this.mode(), 0, plot.values);
    if (valid(plot.mean))
      result.push({
        name: 'Gemiddelde actief',
        color: 1,
        points: [
          [0, plot.mean],
          [plot.bounds.right, plot.mean],
        ],
      });
    if (this.rolling()) append('Gemiddelde over 5 rondes', 2, plot.smooth);
    const point = plot.values[this.cursor()];
    if (valid(point))
      result.push({ name: 'Gekozen ronde', color: 3, points: [[this.cursor(), Math.min(plot.bounds.top, point)]] });
    return result;
  });
}
