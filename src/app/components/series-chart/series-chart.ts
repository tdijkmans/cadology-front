import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { TuiAxes, TuiLineChart } from '@taiga-ui/addon-charts';
import type { TuiPoint } from '@taiga-ui/core';

export type ChartSeries = {
  name: string;
  points: TuiPoint[];
  color: number;
};
export type ChartBounds = {
  left: number;
  right: number;
  bottom: number;
  top: number;
};
export const numberLabel = (value: number) => value.toLocaleString('nl-NL', { maximumFractionDigits: 2 });

@Component({
  selector: 'cad-series-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TuiAxes, TuiLineChart],
  templateUrl: './series-chart.html',
  styleUrl: './series-chart.scss',
})
export class SeriesChart {
  readonly series = input.required<ChartSeries[]>();
  readonly bounds = input<ChartBounds>();
  readonly selection = input<readonly [number, number]>();
  readonly selected = output<number>();
  select(event: PointerEvent) {
    const target = event.currentTarget as HTMLElement;
    const rect = target.getBoundingClientRect();
    if (!rect.width) return;
    if (event.type === 'pointerdown') target.setPointerCapture(event.pointerId);
    else if (!target.hasPointerCapture(event.pointerId)) return;
    const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    this.selected.emit(Math.round(this.scale().left + this.chartWidth() * ratio));
  }
  readonly unit = input.required<string>();
  readonly xLabel = input<(v: number) => string>(numberLabel);
  readonly scale = computed(() => {
    const fixed = this.bounds();
    if (fixed) return fixed;
    let left = Infinity,
      right = -Infinity,
      top = 0;
    for (const series of this.series()) {
      for (const [x, y] of series.points) {
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.max(top, y);
      }
    }
    return { left, right, bottom: 0, top: Math.max(1, top) };
  });
  readonly hasData = computed(() => this.series().some((s) => s.points.length));
  readonly legend = computed(() => Array.from(new Map(this.series().map((s) => [s.name, s])).values()));
  readonly xLabels = computed(() => [this.xLabel()(this.scale().left), this.xLabel()(this.scale().right)]);
  readonly yLabels = computed(() => [
    numberLabel(this.scale().bottom),
    numberLabel((this.scale().top + this.scale().bottom) / 2),
    numberLabel(this.scale().top),
  ]);
  readonly chartWidth = computed(() => Math.max(1, this.scale().right - this.scale().left));
}
