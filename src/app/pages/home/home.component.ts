import { ViewportScroller } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Standings } from './standings';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { Activity } from '@services/dataservice/data.interface';
import { checkList } from '@services/instruction/instructions';
import { HistochartComponent } from '@components/histochart/histochart.component';
import { DistchartComponent } from '@components/distchart/distchart.component';
import { DistchartSeasonComponent } from '@components/distchart-season/distchart-season.component';
import { TrainingStore } from './training-store';
import { SeasonGoal } from './season-goal';
import {
  activeLaps,
  trainingBlocks,
  lapBests,
  distanceBests,
  comparable,
  compareRides,
  hasTimes,
  windows,
} from '../../domain/training/progress';
import { localDate } from './standings-period';
import { LapChart } from './lap-chart';
import {
  analyse,
  Block,
  clock,
  day,
  effortKey,
  Effort,
  efforts,
  Label,
  labels,
  median,
  metres,
  num,
  replaceRange,
  seasonSummary,
  seasonYear,
  speed,
  valid,
  winners,
} from '../../domain/training/analysis';

@Component({
  selector: 'cad-home',
  imports: [
    FormsModule,
    RouterLink,
    Standings,
    LapChart,
    SeasonGoal,
    HistochartComponent,
    DistchartComponent,
    DistchartSeasonComponent,
  ],
  templateUrl: './home.component.html',
})
export class HomeComponent {
  s = inject(TrainingStore);
  private router = inject(Router);
  private viewport = inject(ViewportScroller);
  a = computed(() => {
    const ride = this.s.activity();
    return this.s.selected() === null || ride?.activityId === this.s.selected()
      ? ride
      : undefined;
  });
  recentDistances = computed(() => {
    const rides = this.s.rows().slice(0, 10).reverse();
    const distances = rides.map(metres);
    if (distances.includes(0)) return [];
    const peak = Math.max(...distances);
    return rides.map((ride, index) => ({
      height: (100 * distances[index]) / peak,
      label: this.date(ride) + ' · ' + this.km(ride) + ' km',
    }));
  });
  nav = [
    { name: 'Overzicht', url: '/', path: 'M3 11 12 3l9 8v10h-6v-7H9v7H3Z' },
    {
      name: 'Trainingen',
      url: '/trainingen',
      path: 'M4 5h16v16H4zM8 3v4m8-4v4M4 10h16M8 14h2m4 0h2m-8 3h2',
    },
    {
      name: 'Klassement',
      url: '/klassement',
      path: 'M7 3h10v6a5 5 0 0 1-10 0zM7 5H3q0 6 5 6m9-6h4q0 6-5 6m-4 3v6m-5 1h10',
    },
    {
      name: 'Progressie',
      url: '/progressie',
      path: 'M4 20v-6h4v6zm6 0V4h4v16zm6 0V9h4v11z',
    },
  ];
  page = signal('');
  private requestedId: number | null = null;
  constructor() {
    inject(ActivatedRoute)
      .url.pipe(takeUntilDestroyed())
      .subscribe(([screen, id]) => {
        this.page.set(id ? 'training' : (screen?.path ?? ''));
        this.requestedId = id ? +id.path : null;
        this.s.selected.set(this.requestedId);
        this.removing = '';
        this.reset();
        if (this.router.navigated) this.viewport.scrollToPosition([0, 0]);
      });
  }
  order = signal('Meest recent');
  saved = signal('');
  valid = valid;
  chip = '';
  name = '';
  removing = '';
  filter = signal('');
  season = signal('Beide');
  rink = signal('');
  day = day;
  num = num;
  metres = metres;
  clock = clock;
  speed = speed;
  labels = labels;
  checks = checkList;
  month = signal((new Date().getMonth() + 6) % 12);
  year = seasonYear();
  months = 'jul aug sep okt nov dec jan feb mrt apr mei jun'.split(' ');
  cursor = signal(0);
  range = signal<[number, number]>([0, 0]);
  label: Label = 'Duurblok';
  first = 1;
  last = 1;
  detail = signal(false);
  date(a: Activity) {
    return new Date(a.startTime).toLocaleDateString('nl-NL', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'Europe/Amsterdam',
    });
  }
  km(a: Activity) {
    return valid(metres(a)) ? num(metres(a) / 1000, 2) : '–';
  }
  filtered = computed(() =>
    this.s
      .rows()
      .filter(
        (a) =>
          (this.season() === 'Beide' ||
            a.season ===
              (this.season() === 'Huidig'
                ? 'currentSeasonActivities'
                : 'previousSeasonActivities')) &&
          (a.location + ' ' + day(a) + ' ' + this.date(a))
            .toLowerCase()
            .includes(this.filter().trim().toLowerCase()),
      )
      .sort((a, b) => {
        switch (this.order()) {
          case 'Afstand':
            return metres(b) - metres(a);
          case 'Topsnelheid':
            return b.bestLap.speed - a.bestLap.speed;
          case 'Aantal rondes':
            return b.lapCount - a.lapCount;
          default:
            return +new Date(b.startTime) - +new Date(a.startTime);
        }
      }),
  );
  blocks = computed(() => {
    const ride = this.a();
    return ride ? trainingBlocks(ride, this.s.journal().blocks) : [];
  });
  active = computed(() => {
    const a = this.a();
    return a ? activeLaps(a, this.blocks()) : [];
  });
  stats = computed(() => analyse(this.active()));
  rolling = computed(() => windows(this.active(), 5));
  reference = signal<number | null>(null);
  peers = computed(() => {
    const a = this.a();
    return a ? comparable(a, this.s.rows()) : [];
  });
  previousRide = computed(
    () =>
      this.peers().find((p) => p.activityId === this.reference()) ??
      this.peers()[0],
  );
  difference = computed(() => {
    const a = this.a(),
      other = this.previousRide();
    if (!a || !other) return null;
    return compareRides(a, other, this.active(), this.activeFor(other));
  });
  delta(value: number) {
    const ms = Math.round(value * 1000);
    return ms === 0
      ? 'Even snel'
      : num(Math.abs(ms) / 1000, 3) +
          ' s ' +
          (ms < 0 ? 'sneller' : 'langzamer');
  }
  stamp(a: Activity) {
    return (
      this.date(a) +
      ' · ' +
      new Date(a.startTime).toLocaleTimeString('nl-NL', {
        timeZone: 'Europe/Amsterdam',
        hour: '2-digit',
        minute: '2-digit',
      })
    );
  }
  activeFor(a: Activity) {
    return activeLaps(
      a,
      trainingBlocks(a, this.s.readEntry(a.activityId).blocks),
    );
  }
  personalBests(a: Activity, active: Activity['laps']) {
    return [...lapBests(a, active), ...efforts(a, active)];
  }
  goalTotals = computed(() => seasonSummary(this.s.current().rows));
  localDate = localDate;
  blockRows = computed(() =>
    this.blocks().map((b) => ({
      ...b,
      stats: analyse(this.a()?.laps.slice(b.start, b.end + 1) ?? []),
    })),
  );
  rangeStats = computed(() =>
    analyse(this.a()?.laps.slice(this.range()[0], this.range()[1] + 1) ?? []),
  );
  session = computed(() => {
    const a = this.a();
    return a ? this.personalBests(a, this.active()) : [];
  });
  rinks = computed(() => [...new Set(this.s.rows().map((a) => a.location))]);
  comparison = computed(() => {
    const filter = (rows: Activity[]) =>
      rows.filter((a) => !this.rink() || this.rink() === a.location);
    const current = filter(this.s.current().rows),
      previous = filter(this.s.previous().rows);
    const summaries = [seasonSummary(current), seasonSummary(previous)];
    const best = (rows: Activity[]) =>
      winners(rows.flatMap((a) => this.personalBests(a, this.activeFor(a))));
    const now = best(current),
      before = best(previous);
    return {
      current,
      previous,
      summaries,
      incomplete:
        [...current, ...previous].some((r) => !hasTimes(r)) ||
        this.s.busy() ||
        !!this.s.current().message ||
        !!this.s.previous().message,
      distances: distanceBests([...current, ...previous]),
      max: Math.max(1, ...summaries.flatMap((s) => s.months)),
      table: winners([...now, ...before]).map((e) => {
        const same = (other: Effort) => effortKey(e) === effortKey(other);
        return { e, now: now.find(same), before: before.find(same) };
      }),
    };
  });
  insights = computed(() => {
    const a = this.a();
    if (!a) return [];
    const stats = this.stats(),
      lines: string[] = [];
    if (stats.fastest >= 0) {
      const best = a.laps[stats.fastest];
      lines.push(
        'Je snelste actieve ronde was nummer ' +
          best.lapNr +
          ' in ' +
          num(best.duration, 3) +
          ' s. Dat is ' +
          num(median(this.active().map((l) => l.duration)) - best.duration, 2) +
          ' s onder je actieve mediaan.',
      );
    }
    const run = this.session().find((e) => e.target === 5000);
    if (run)
      lines.push(
        'Je beste gemeten 5 km liep van ronde ' +
          a.laps[run.start].lapNr +
          ' tot en met ' +
          a.laps[run.end].lapNr +
          ' in ' +
          this.result(run) +
          '.',
      );
    if (stats.longest >= 3)
      lines.push(
        'Je versnelde ' +
          (stats.longest - 1) +
          ' keer achter elkaar tussen ronde ' +
          a.laps[stats.runEnd - stats.longest + 1].lapNr +
          ' en ' +
          a.laps[stats.runEnd].lapNr +
          '.',
      );
    const steady = this.blockRows()
      .filter(
        (b) =>
          b.label === 'Duurblok' && b.stats.complete && b.end - b.start >= 4,
      )
      .sort((x, y) => x.stats.deviation - y.stats.deviation)[0];
    if (steady)
      lines.push(
        'Je meest constante duurblok van minstens vijf rondes was ' +
          (steady.start + 1) +
          '–' +
          (steady.end + 1) +
          '. Gemiddeld ' +
          num(steady.stats.mean, 2) +
          ' s, standaardafwijking ' +
          num(steady.stats.deviation, 2) +
          ' s.',
      );
    const longest = this.blockRows()
      .filter(
        (b) =>
          b.label === 'Duurblok' && b.stats.complete && b.end - b.start >= 7,
      )
      .sort((a, b) => b.end - b.start - (a.end - a.start))[0];
    if (longest) {
      const count = Math.floor((longest.end - longest.start + 1) / 2);
      const start = analyse(
        a.laps.slice(longest.start, longest.start + count),
      ).mean;
      const finish = analyse(
        a.laps.slice(longest.end - count + 1, longest.end + 1),
      ).mean;
      const delta = finish - start;
      lines.push(
        'Tempoverloop in je langste duurblok (' +
          (longest.start + 1) +
          '–' +
          (longest.end + 1) +
          '): de laatste ' +
          count +
          ' rondes waren ' +
          (Math.abs(delta) < 0.005
            ? 'even snel als'
            : 'gemiddeld ' +
              num(Math.abs(delta), 2) +
              ' s per ronde ' +
              (delta < 0 ? 'sneller' : 'langzamer') +
              ' dan') +
          ' de eerste ' +
          count +
          '.',
      );
    }
    return lines.slice(0, 3);
  });
  logs = computed(() =>
    this.s.rows().map((a) => this.s.readEntry(a.activityId).ratings),
  );
  ratings = computed(() =>
    this.checks.map((c) => {
      const scores = this.logs()
        .map((scores) => scores[c.checkId])
        .filter(valid);
      return {
        ...c,
        count: scores.length,
        mean: scores.length
          ? num(scores.reduce((x, y) => x + y, 0) / scores.length)
          : '–',
      };
    }),
  );
  rate(id: number, n: number) {
    const ratings = this.s.journal().ratings;
    this.s.update({ ratings: { ...ratings, [id]: ratings[id] === n ? 0 : n } });
  }
  title(e: Effort) {
    if (e.lapTarget) return e.target + ' × ' + e.activity.trackLength + ' m';
    return e.timed
      ? e.target / 60 + ' min'
      : e.target < 1000
        ? e.target + ' m'
        : num(e.target / 1000, e.target % 1000 ? 1 : 0) + ' km';
  }
  result(e?: Effort) {
    return e
      ? (e.estimated ? '≈ ' : '') +
          (e.timed ? num(e.value / 1000, 3) + ' km' : clock(e.value))
      : '–';
  }
  reset() {
    this.reference.set(null);
    this.saved.set('');
    this.range.set([0, 0]);
    this.cursor.set(0);
    this.first = this.last = 1;
    this.detail.set(false);
    this.label = 'Duurblok';
  }
  open(a: Activity, e?: Effort) {
    void this.router.navigate(['/trainingen', a.activityId]).then((ok) => {
      if (ok && e && this.s.selected() === a.activityId) this.focusRange(e);
    });
  }
  focusRange(b: Pick<Block, 'start' | 'end'>, label?: Label) {
    this.saved.set('');
    this.first = b.start + 1;
    this.last = b.end + 1;
    this.range.set([b.start, b.end]);
    this.cursor.set(b.start);
    if (label) this.label = label;
    setTimeout(() =>
      document.getElementById('rondes')?.scrollIntoView?.({ block: 'start' }),
    );
  }
  mark(start: boolean) {
    const pos = this.cursor();
    if (start) {
      this.first = pos + 1;
      this.last = Math.max(this.first, this.last || 1);
    } else {
      this.last = pos + 1;
      this.first = Math.min(this.last, this.first || 1);
    }
    this.edit();
    this.cursor.set(pos);
  }
  edit() {
    this.saved.set('');
    if (this.validRange()) {
      this.range.set([this.first - 1, this.last - 1]);
      this.cursor.set(this.first - 1);
    }
  }
  validRange() {
    return (
      Number.isInteger(this.first) &&
      Number.isInteger(this.last) &&
      this.first >= 1 &&
      this.last >= this.first &&
      this.last <= (this.a()?.laps.length ?? 0)
    );
  }
  saveBlock() {
    if (!this.validRange()) return;
    this.s.update({
      blocks: replaceRange(
        this.blocks(),
        this.first - 1,
        this.last - 1,
        this.label,
      ),
    });
    this.saved.set(
      this.s.storageError()
        ? ''
        : this.label +
            ' bewaard voor ronde ' +
            this.first +
            '–' +
            this.last +
            '.',
    );
  }
  switch(code: string) {
    this.s.switchTo(code);
    this.clearFilters();
    void this.router.navigateByUrl(code ? '/' : '/profiel');
  }
  clearFilters() {
    this.filter.set('');
    this.season.set('Beide');
    this.rink.set('');
  }
  add() {
    if (this.s.add(this.chip, this.name)) {
      this.chip = this.name = '';
      this.clearFilters();
      if (this.page() === 'training') this.s.selected.set(this.requestedId);
      else void this.router.navigateByUrl('/');
    }
  }
  remove(code: string) {
    this.s.remove(code);
    this.clearFilters();
    this.removing = '';
    this.reset();
  }
  refresh() {
    this.s.load(true);
    this.reset();
  }
}
