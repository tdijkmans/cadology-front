import { Component, computed, input, model, signal } from '@angular/core';
import type { Activity } from '@services/dataservice/data.interface';
import { median, num, speed, valid } from './analysis';

@Component({
  selector: 'cad-lap-chart',
  template: `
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
    @if (plot(); as graph) {
      <div class="readout" aria-live="polite">
        <span>Ronde {{ lap()?.lapNr }}</span
        ><strong>{{ num(lap()?.duration || 0, 3) }} s</strong>
        <span>{{ velocity() ? num(velocity(), 2) : '–' }} km/u</span>
      </div>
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
                <stop stop-color="#3064ee" stop-opacity=".24" />
                <stop offset="1" stop-color="#3064ee" stop-opacity=".01" />
              </linearGradient>
            </defs>
            <path
              d="M0 5H600M0 77H600M0 149H600"
              stroke="#dce4ef"
              stroke-dasharray="4 5"
            />
            <rect
              [attr.x]="graph.left"
              [attr.width]="graph.width"
              y="0"
              height="154"
              fill="#dbe7ff"
            />
            <path [attr.d]="graph.area" fill="url(#wash)" />
            <path
              [attr.d]="graph.line"
              stroke="#235cea"
              stroke-width="2.2"
              stroke-linejoin="round"
              fill="none"
              vector-effect="non-scaling-stroke"
            />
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
                : 'Volledige schaal · ' + graph.clipped.length + ' uitschieters'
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
    }
  `,
})
export class LapChart {
  activity = input.required<Activity>();
  cursor = model.required<number>();
  range = input.required<[number, number]>();
  modes = ['Tijd', 'Snelheid'];
  mode = signal('Tijd');
  full = signal(false);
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
    const clean = values.filter(valid);
    if (!clean.length) return null;
    const center = median(clean);
    const min = Math.max(0, Math.min(...clean) - 0.5);
    const max = Math.min(
      Math.max(...clean) + 0.5,
      this.full() ? Infinity : center * 1.35 + 0.5,
    );
    const dx = 600 / Math.max(1, values.length - 1);
    const points = values.map((v, i) =>
      valid(v)
        ? {
            x: i * dx,
            y: 149 - (144 * (Math.min(max, v) - min)) / (max - min),
            v,
          }
        : null,
    );
    let line = '',
      area = '';
    points.forEach((p, i) => {
      if (!p) return;
      const pos = p.x + ',' + p.y;
      line += (points[i - 1] ? 'L' : 'M') + pos;
      area += (points[i - 1] ? 'L' : 'M' + p.x + ',154L') + pos;
      if (!points[i + 1]) area += 'L' + p.x + ',154Z';
    });
    const [start, end] = this.range();
    return {
      min,
      max,
      points,
      line,
      area,
      left: Math.max(0, (start - 0.5) * dx),
      width: Math.max(2, (end - start + 1) * dx),
      clipped: points.filter((p) => p && p.v > max).map((p) => p!),
    };
  });
}
