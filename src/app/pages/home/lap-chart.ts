import { Component, computed, input, model, signal } from '@angular/core';
import type { Activity } from '@services/dataservice/data.interface';
import { activeLaps, windows } from './progress';
import { type Block, consecutive, median, num, speed, valid } from './analysis';

@Component({
  selector: 'cad-lap-chart',
  template: `
    <div class="lap-view" [class.enlarged]="large()">
      <div class="row wrap">
        <h2>Ronde voor ronde</h2>
        <div class="toggle">
          @for (m of modes; track m) {
            <button [attr.aria-pressed]="mode() === m" (click)="mode.set(m)">
              {{ m }}
            </button>
          }
        </div>
      </div>
      <div class="row wrap lap-tools">
        <button
          class="link"
          [attr.aria-pressed]="rolling()"
          (click)="rolling.set(!rolling())"
        >
          Gemiddelde over 5 rondes
        </button>
        <button
          class="link"
          [attr.aria-pressed]="large()"
          (click)="large.set(!large())"
        >
          {{ large() ? 'Verkleinen' : 'Vergroten' }}
        </button>
      </div>
      @if (plot(); as graph) {
        <div class="readout" aria-live="polite">
          <span>Ronde {{ lap()?.lapNr }} · {{ graph.labels[cursor()] }}</span
          ><strong>{{ num(lap()?.duration || invalid, 3) }} s</strong>
          <span>{{ velocity() ? num(velocity(), 2) : '–' }} km/u</span>
        </div>
        @if (rolling()) {
          <small
            >Laatste 5 · {{ num(graph.smooth[cursor()] ?? invalid, 2) }}
            {{ graph.unit }}</small
          >
        }
        <div class="chart">
          <div class="axis">
            <span>{{ num(graph.max) }}</span><span>{{
              num((graph.max + graph.min) / 2)
            }}</span
            ><span>{{ num(graph.min) }}</span>
          </div>
          <div class="plot">
            <svg
              viewBox="0 0 600 154"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="wash" x1="0" x2="0" y1="0" y2="1">
                  <stop stop-color="var(--accent)" stop-opacity=".24" />
                  <stop
                    offset="1"
                    stop-color="var(--accent)"
                    stop-opacity=".01"
                  />
                </linearGradient>
              </defs>
              <path
                d="M0 5H600M0 77H600M0 149H600"
                stroke="var(--line)"
                stroke-dasharray="4 5"
              />
              @for (band of graph.bands; track band.x) {
                <rect
                  [attr.x]="band.x"
                  [attr.width]="band.width"
                  y="0"
                  height="154"
                  [attr.fill]="band.pause ? '#f8e6d6' : 'var(--tint)'"
                />
              }
              <rect
                [attr.x]="graph.left"
                [attr.width]="graph.width"
                y="0"
                height="154"
                fill="var(--selection)"
              />
              <path [attr.d]="graph.area" fill="url(#wash)" />
              <path
                [attr.d]="graph.line"
                stroke="var(--accent)"
                stroke-width="2.2"
                stroke-linejoin="round"
                fill="none"
                vector-effect="non-scaling-stroke"
              />
              @if (graph.meanY !== null) {
                <line
                  x1="0"
                  x2="600"
                  [attr.y1]="graph.meanY"
                  [attr.y2]="graph.meanY"
                  stroke="var(--fog)"
                  stroke-dasharray="6 4"
                  stroke-width="1.5"
                />
              }
              @if (rolling()) {
                <path
                  [attr.d]="graph.trend"
                  stroke="#67499a"
                  stroke-width="2.5"
                  fill="none"
                  vector-effect="non-scaling-stroke"
                />
                @for (p of graph.isolated; track p.x) {
                  <circle
                    [attr.cx]="p.x"
                    [attr.cy]="p.y"
                    r="3"
                    fill="#67499a"
                  />
                }
              }
              @if (graph.best; as best) {
                <circle
                  [attr.cx]="best.x"
                  [attr.cy]="best.y"
                  r="5"
                  fill="#b84814"
                  stroke="white"
                  stroke-width="1.5"
                />
              }
              @for (p of graph.clipped; track p.x) {
                <circle [attr.cx]="p.x" [attr.cy]="p.y" r="3" fill="#d65d1b" />
              }
            </svg>
            @if (graph.points[cursor()]; as p) {
              <span class="pin" [style.left.%]="p.x / 6"
                ><i [style.top.%]="(100 * p.y) / 154"></i
              ></span>
            }
            <input
              type="range"
              min="0"
              [max]="activity().laps.length - 1"
              [value]="cursor()"
              (input)="cursor.set(+$any($event.target).value)"
              aria-label="Selecteer ronde"
              [attr.aria-valuetext]="'Ronde ' + lap()?.lapNr"
            />
          </div>
        </div>
        <div class="xaxis">
          <span>Ronde {{ activity().laps[0].lapNr }}</span
          ><span>{{ activity().laps.at(-1)?.lapNr }}</span>
        </div>
        <div class="lap-key">
          <span>Actief</span><span class="rest">Pauze</span>
          @if (graph.meanY !== null) {
            <span class="average"
              >Gem. actief {{ num(graph.mean, 2) }} {{ graph.unit }}</span
            >
          }
          @if (rolling()) {
            <span class="trend">5 rondes</span>
          }
        </div>
        @if (graph.fastest >= 0) {
          <button class="link best-lap" (click)="cursor.set(graph.fastest)">
            ● Snelste actieve ronde ·
            {{ activity().laps[graph.fastest].lapNr }} ·
            {{ num(activity().laps[graph.fastest].duration, 3) }} s
          </button>
        }
        <small
          >{{ graph.count }} van {{ activity().laps.length }} rondes tellen mee.
          Pauzes en ongeldige tijden tellen niet mee. Een onderbreking start een
          nieuwe reeks.</small
        >
        <div class="row">
          <button
            class="step"
            aria-label="Vorige ronde"
            [disabled]="!cursor()"
            (click)="cursor.set(cursor() - 1)"
          >
            ‹
          </button>
          @if (graph.clipped.length || full()) {
            <button class="link" (click)="full.set(!full())">
              {{
                full()
                  ? 'Inzoomen op tempo'
                  : 'Volledige schaal · ' +
                    graph.clipped.length +
                    ' uitschieters'
              }}
            </button>
          } @else {
            <small>Veeg over de grafiek</small>
          }
          <button
            class="step"
            aria-label="Volgende ronde"
            [disabled]="cursor() >= activity().laps.length - 1"
            (click)="cursor.set(cursor() + 1)"
          >
            ›
          </button>
        </div>
      } @else {
        <p>Geen geldige meetwaarden voor deze grafiek.</p>
      }
    </div>
  `,
})
export class LapChart {
  activity = input.required<Activity>();
  cursor = model.required<number>();
  range = input.required<[number, number]>();
  modes = ['Tijd', 'Snelheid'];
  mode = signal('Tijd');
  full = signal(false);
  blocks = input.required<Block[]>();
  large = signal(false);
  rolling = signal(false);
  invalid = NaN;
  num = num;
  lap = computed(() => this.activity().laps[this.cursor()]);
  velocity = computed(() =>
    this.lap() ? speed(this.lap(), this.activity().trackLength) : 0,
  );
  plot = computed(() => {
    const a = this.activity(),
      times = this.mode() === 'Tijd';
    const values = a.laps.map((l) =>
      times ? l.duration : speed(l, a.trackLength),
    );
    const active = activeLaps(a, this.blocks());
    const labels = Array<string>(a.laps.length);
    for (const b of this.blocks()) labels.fill(b.label, b.start, b.end + 1);
    const included = values.filter(
      (v, i) => valid(v) && valid(active[i].duration),
    );
    const mean = included.reduce((sum, n) => sum + n, 0) / included.length;
    const fastest = active.reduce(
      (best, l, i) =>
        valid(l.duration) && (best === -1 || l.duration < active[best].duration)
          ? i
          : best,
      -1,
    );
    const smooth = windows(active, 5).map((total, i) => {
      if (total === null) return null;
      if (times) return total / 5;
      const window = values.slice(i - 4, i + 1);
      return window.every(valid) ? window.reduce((s, n) => s + n, 0) / 5 : null;
    });
    const clean = values.filter(valid);
    if (!clean.length) return null;
    const center = median(clean);
    const min = Math.max(0, Math.min(...clean) - 0.5);
    const max = Math.min(
      Math.max(...clean) + 0.5,
      this.full()
        ? Infinity
        : Math.max(center * 1.35 + 0.5, valid(mean) ? mean + 0.5 : 0),
    );
    const dx = 600 / Math.max(1, values.length - 1);
    const y = (v: number) =>
      149 - (144 * (Math.min(max, v) - min)) / (max - min);
    const bands = this.blocks().map((b) => ({
      x: Math.max(0, (b.start - 0.5) * dx),
      width: (b.end + 0.5) * dx - Math.max(0, (b.start - 0.5) * dx),
      pause: b.label === 'Pauze',
    }));
    const isolated: { x: number; y: number }[] = [];
    const trend = smooth
      .map((v, i) => {
        if (v === null) return '';
        if (!smooth[i - 1] && !smooth[i + 1])
          isolated.push({ x: i * dx, y: y(v) });
        return (smooth[i - 1] ? 'L' : 'M') + i * dx + ',' + y(v);
      })
      .join('');
    const points = values.map((v, i) =>
      valid(v)
        ? {
            x: i * dx,
            y: y(v),
            v,
          }
        : null,
    );
    let line = '',
      area = '';
    points.forEach((p, i) => {
      if (!p) return;
      const pos = p.x + ',' + p.y;
      const connected = points[i - 1] && consecutive(a.laps[i - 1], a.laps[i]);
      line += (connected ? 'L' : 'M') + pos;
      area += (connected ? 'L' : 'M' + p.x + ',154L') + pos;
      if (!points[i + 1] || !consecutive(a.laps[i], a.laps[i + 1]))
        area += 'L' + p.x + ',154Z';
    });
    const [start, end] = this.range();
    return {
      min,
      max,
      points,
      fastest,
      best: points[fastest],
      mean,
      meanY: valid(mean) ? y(mean) : null,
      labels,
      unit: times ? 's' : 'km/u',
      count: included.length,
      smooth,
      trend,
      isolated,
      bands,
      line,
      area,
      left: Math.max(0, (start - 0.5) * dx),
      width: Math.max(2, (end - start + 1) * dx),
      clipped: points.filter((p) => p && p.v > max).map((p) => p!),
    };
  });
}
