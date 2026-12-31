import { TuiSelect } from '@taiga-ui/kit';
import { TuiTitle, TuiButton, TuiLink, TuiAppearance, TuiTextfield, TuiInput, TuiNotification } from '@taiga-ui/core';
import { TuiCardLarge } from '@taiga-ui/layout';
import { TuiTable } from '@taiga-ui/addon-table';
import { FormsModule } from '@angular/forms';

import { periods, type Period, shift, localDate, isDate } from './standings-period';
import { ActivatedRoute, RouterLink, Router } from '@angular/router';
import { Component, type OnInit, computed, effect, inject, input, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { read, TrainingStore } from '../training/training-store';
import { clock, num } from '../../domain/training/analysis';

type Rink = {
  id: number;
  city: string;
  track_length_m: number;
};
const haarlem: Rink = { id: 2822, city: 'Haarlem', track_length_m: 400 };

type Rider = {
  rank: number;
  pos: number;
  score: number;
  mine: boolean;
  member: number | null;
  chipCode?: string;
  bookmark?: string;
  duplicate?: boolean;
  name: string | null;
  laps: number;
  metres: number;
};
export function riderName(name: string | null, local?: string) {
  return name?.trim() ? name : local?.trim() || '—';
}

type Point = {
  day: string;
  rank: number;
};
type Board = {
  rows: Rider[];
  me: Rider | null;
  targets: Rider[];
  participants: number;
  found?: number;
  scanned?: boolean;
  coveredFrom?: string | null;
  updated: string | null;
  partial: boolean;
  start: string;
  end: string;
  processed: number;
  pending: number;
};
type Group = {
  name: string;
  codes: string[];
};
const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Amsterdam' }).format(new Date());
export const metrics = {
  laps: 'Rondes',
  distance: 'Kilometers',
  fastest: 'Snelste ronde',
  speed: 'Topsnelheid',
  activities: 'Trainingen',
  days: 'Schaatsdagen',
  longest: 'Langste training',
};
export type Metric = keyof typeof metrics;
export function score(metric: Metric, n: number) {
  switch (metric) {
    case 'fastest':
      return clock(n / 1000);
    case 'distance':
    case 'longest':
      return num(n / 1000, 2) + ' km';
    case 'speed':
      return num(n, 2) + ' km/u';
    default:
      return n.toLocaleString('nl-NL');
  }
}
export function gap(metric: Metric, me: number, target: number) {
  if (metric === 'fastest') return num((me - target + 1) / 1000, 3) + ' s sneller';
  if (metric === 'speed') return num(target - me + 0.01, 2) + ' km/u sneller';
  if (metric === 'longest') return 'Meer dan ' + score(metric, target) + ' in één training';
  if (metric === 'distance') return 'Meer dan ' + score(metric, target - me) + ' extra';
  const n = target - me + 1;
  const units = {
    laps: ['ronde', 'rondes'],
    days: ['schaatsdag', 'schaatsdagen'],
    activities: ['training', 'trainingen'],
  };
  return n + ' ' + units[metric][Number(n !== 1)] + ' extra';
}
@Component({
  selector: 'cad-standings',
  imports: [
    TuiSelect,
    TuiTitle,
    TuiButton,
    TuiLink,
    TuiAppearance,
    TuiTextfield,
    TuiInput,
    TuiNotification,
    TuiCardLarge,
    TuiTable,
    FormsModule,
    RouterLink,
  ],
  templateUrl: './standings.html',
})
export class Standings implements OnInit {
  compact = input(false);
  private http = inject(HttpClient);
  store = inject(TrainingStore);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  periods = Object.entries(periods);
  metrics = Object.entries(metrics);
  metricName = metrics;
  otherMetrics = (Object.keys(metrics) as Metric[]).slice(3);
  otherMetric = computed(() => (this.otherMetrics.includes(this.metric()) ? this.metric() : null));
  formatMetric = (key: Metric) => metrics[key];
  groupNames = computed(() => ['Iedereen', 'Vrienden', ...this.groups().map((g) => g.name)]);
  metric = signal<Metric>('laps');
  period = signal<Period>('week');
  date = signal(today());
  until = signal(today());
  max = today();
  page = signal(1);
  view = signal<'top' | 'around' | 'favorites'>('top');
  search = signal('');
  typed = signal('');
  queryChanged(value: string) {
    this.typed.set(value);
    if (!value && this.search()) this.find('');
  }
  favorites = signal(read<{ key: string; name: string }[]>('cad.favorites', []));
  notice = signal('');
  shareUrl = signal('');
  localDate = localDate;
  next = computed(() => shift(this.period(), this.date(), this.until(), 1, this.max));
  previous = computed(() => shift(this.period(), this.date(), this.until(), -1, this.max));
  favoriteLimit = computed(() => (this.store.code() ? 49 : 50));
  rinks = signal<Rink[]>([haarlem]);
  rink = signal(haarlem);
  resolving = signal(false);
  selectRink(rink: Rink) {
    this.rink.set(rink);
    this.change();
  }
  ngOnInit() {
    if (this.compact()) return;
    const params = this.route.snapshot.queryParams;
    const shared = Object.keys(params).length > 0;
    const settings = shared ? params : read<Record<string, string>>('cad.boardPrefs', {});
    const requested = settings['rinkId'];
    this.resolving.set(!!requested && requested !== String(haarlem.id));
    this.http.get<{ rinks: Rink[] }>(environment.apiUrl + '/rinks', { timeout: 10000 }).subscribe({
      next: (result) => {
        const available = Array.isArray(result?.rinks)
          ? result.rinks.filter((r) => Number.isSafeInteger(r?.id) && r.id > 0 && r.city && r.track_length_m > 0)
          : [];
        if (available.length) this.rinks.set(available);
        const selected = this.rinks().find((r) => String(r.id) === requested);
        if (this.resolving() || !this.rinks().some((r) => r.id === this.rink().id))
          this.rink.set(selected ?? this.rinks().find((r) => r.id === haarlem.id) ?? this.rinks()[0]);
        if (requested && !selected) this.notice.set('Deze baan is niet beschikbaar. Je ziet ' + this.rink().city + '.');
        this.resolving.set(false);
      },
      error: () => {
        this.notice.set('Banen ophalen mislukt. Je ziet Haarlem.');
        this.resolving.set(false);
      },
    });
    const p = settings['period'],
      m = settings['metric'];
    if (typeof p === 'string' && Object.hasOwn(periods, p)) this.period.set(p as Period);
    if (typeof m === 'string' && Object.hasOwn(metrics, m)) this.metric.set(m as Metric);
    for (const [key, field] of [
      ['date', this.date],
      ['until', this.until],
    ] as const) {
      const value = settings[key];
      if (typeof value === 'string' && isDate(value) && value <= this.max) field.set(value);
    }
  }
  publicParams() {
    return {
      rinkId: String(this.rink().id),
      period: this.period(),
      date: this.date(),
      metric: this.metric(),
      ...(this.period() === 'custom' ? { until: this.until() } : {}),
    };
  }
  async share() {
    const url = new URL(
      this.router.serializeUrl(
        this.router.createUrlTree(['/klassement'], {
          queryParams: this.publicParams(),
        }),
      ),
      document.baseURI,
    ).href;
    this.shareUrl.set(url);
    try {
      await navigator.clipboard.writeText(url);
      this.notice.set('Openbare link gekopieerd. Persoonlijke filters blijven privé.');
    } catch {
      this.notice.set('Kopieer de openbare link hieronder.');
    }
  }
  changePeriod(value: Period) {
    if (value === 'custom') {
      this.date.set(this.board()?.start ?? this.date());
      this.until.set(this.board()?.end ?? this.max);
    }
    this.period.set(value);
    this.change();
  }
  step(value: { date: string; until: string } | null) {
    if (!value) return;
    this.date.set(value.date);
    this.until.set(value.until);
    this.change();
  }
  change() {
    this.reset();
    if (!this.validDates()) return;
    const params = this.publicParams();
    // Regular periods follow the calendar on a new visit. Shared links pin the date.
    try {
      localStorage.setItem(
        'cad.boardPrefs',
        JSON.stringify(
          this.period() === 'custom'
            ? params
            : {
                rinkId: params.rinkId,
                metric: this.metric(),
                period: this.period(),
              },
        ),
      );
    } catch {
      this.notice.set('Voorkeuren opslaan is mislukt.');
    }
    void this.router.navigate(['/klassement'], {
      queryParams: params,
      replaceUrl: true,
    });
  }
  validDates() {
    return (
      isDate(this.date()) &&
      this.date() <= this.max &&
      (this.period() !== 'custom' ||
        (isDate(this.until()) &&
          this.until() <= this.max &&
          this.until() >= this.date() &&
          Date.parse(this.until()) - Date.parse(this.date()) <= 365 * 86400000))
    );
  }
  show(value: 'top' | 'around' | 'favorites', group = 'Iedereen') {
    this.view.set(value);
    this.group.set(group);
    this.editing.set(false);
    this.warning.set('');
    this.typed.set('');
    this.search.set('');
    this.reset();
  }
  find(value: string) {
    this.typed.set(value);
    this.search.set(value.trim());
    if (this.view() === 'around') this.view.set('top');
    this.reset();
  }
  starred(key: string) {
    return this.favorites().some((f) => f.key === key);
  }
  star(key: string, name: string) {
    const list = this.favorites();
    const next = this.starred(key) ? list.filter((f) => f.key !== key) : [...list, { key, name }];
    if (next.length > this.favoriteLimit() && next.length > list.length) {
      this.notice.set('Maximaal 50 transponders inclusief je eigen transponder. Verwijder eerst een favoriet.');
      return;
    }
    try {
      localStorage.setItem('cad.favorites', JSON.stringify(next));
    } catch {
      this.notice.set('Favorieten opslaan is mislukt.');
      return;
    }
    this.favorites.set(next);
    this.notice.set(this.starred(key) ? 'Favoriet toegevoegd.' : 'Favoriet verwijderd.');
    if (this.view() === 'favorites') this.page.set(1);
  }
  nearest = computed(() => {
    const b = this.board();
    return b?.me ? b.targets.find((r) => r.pos === b.me!.rank - 1) : undefined;
  });
  goals = computed(() => this.board()?.targets?.filter((r) => r !== this.nearest()) ?? []);
  reload = signal(0);
  board = signal<Board | null>(null);
  message = signal('');
  group = signal('Iedereen');
  groups = signal<Group[]>(read<Group[]>('cad.groups', []));
  chosen = signal<string[]>([]);
  draft = signal('');
  editing = signal(false);
  warning = signal('');
  points = signal<Point[]>([]);
  progress = signal(false);
  progressMessage = signal('');
  score = score;
  gap = gap;
  time = computed(() => {
    const t = this.board()?.updated;
    return t
      ? new Date(t).toLocaleString('nl-NL', {
          timeZone: 'Europe/Amsterdam',
          dateStyle: 'short',
          timeStyle: 'short',
        })
      : '';
  });
  members = computed(() => {
    if (this.group() === 'Iedereen') return [];
    const all = this.store.chips().map((c) => c.code);
    const group = this.groups().find((g) => g.name === this.group());
    return [...new Set([this.store.code(), ...(group ? group.codes.filter((code) => all.includes(code)) : all)])];
  });
  filters = computed(() => ({
    rinkId: this.rink().id,
    period: this.period(),
    date: this.date(),
    until: this.until(),
    metric: this.metric(),
    mine: this.store.code() || undefined,
    members: this.members(),
    favorites: this.view() === 'favorites' ? this.favorites().map((f) => f.key) : undefined,
    refresh: this.reload(),
  }));
  constructor() {
    effect((cleanup) => {
      const data = this.filters();
      this.message.set('');
      this.progress.set(false);
      this.board.set(null);
      if (this.resolving()) return;
      if (!this.validDates()) {
        this.message.set('Kies een geldige periode van maximaal 366 dagen.');
        return;
      }
      if (data.favorites?.length === 0) {
        this.message.set('Nog geen favorieten. Tik op een ster bij een rijder in de top.');
        return;
      }
      if (data.members.length > 50 || (data.favorites?.length ?? 0) > this.favoriteLimit()) {
        this.message.set('Selecteer maximaal 50 transponders.');
        return;
      }
      const request = this.http
        .post<Board>(
          environment.apiUrl + '/standings',
          {
            ...data,
            page: this.page(),
            search: this.search(),
            around: this.view() === 'around',
          },
          { timeout: 20000 },
        )
        .subscribe({
          next: (b) => {
            if (!Array.isArray(b?.rows)) this.message.set('Onverwacht antwoord van de server.');
            else if (!b.updated && !b.rows.length) this.message.set('Er zijn nog geen trainingen gesynchroniseerd.');
            else {
              if ((data.favorites || this.search() || this.view() === 'around') && b.found === undefined) {
                this.message.set('Deze selectie is nog niet beschikbaar. Probeer het later opnieuw.');
                return;
              }
              this.board.set(b);
            }
          },
          error: (e) =>
            this.message.set(
              e.status === 503
                ? 'De synchronisatie voor ' + this.rink().city + ' is nog niet ingesteld.'
                : 'Laden mislukt. Controleer je selectie en probeer opnieuw.',
            ),
        });
      cleanup(() => request.unsubscribe());
    });
    effect((cleanup) => {
      const data = this.filters();
      this.points.set([]);
      this.progressMessage.set('Verloop ophalen…');
      if (!this.progress() || !this.board()?.me) return;
      const request = this.http
        .post<{ points: Point[] }>(environment.apiUrl + '/standings/progress', data, { timeout: 25000 })
        .subscribe({
          next: (r) => {
            this.points.set(r.points);
            if (!r.points.length) this.progressMessage.set('Nog geen posities voor deze periode.');
          },
          error: () => this.progressMessage.set('Verloop niet beschikbaar.'),
        });
      cleanup(() => request.unsubscribe());
    });
  }
  name(r: Rider) {
    const chip = this.store.chips().find((c) => c.code === this.members()[(r.member ?? 0) - 1]);
    return riderName(r.name, r.chipCode || (r.mine ? this.store.code() : chip?.code));
  }
  reset() {
    this.notice.set('');
    this.shareUrl.set('');
    this.page.set(1);
    this.progress.set(false);
  }
  toggle(code: string) {
    this.chosen.update((list) => (list.includes(code) ? list.filter((c) => c !== code) : [...list, code]));
  }
  saveGroup(remove = false) {
    const name = remove ? this.group() : this.draft().trim();
    if (
      !name ||
      ['Iedereen', 'Vrienden'].includes(name) ||
      (!remove && (!this.chosen().length || this.chosen().length > 49))
    ) {
      this.warning.set('Kies een groepsnaam en 1 tot 49 andere transponders.');
      return;
    }
    const list = this.groups().filter((g) => g.name !== name);
    if (!remove) list.push({ name, codes: this.chosen() });
    try {
      localStorage.setItem('cad.groups', JSON.stringify(list));
    } catch {
      this.warning.set('Opslaan mislukt op dit apparaat.');
      return;
    }
    this.groups.set(list);
    this.show('top', remove ? 'Iedereen' : name);
    this.editing.set(false);
    this.draft.set('');
    this.chosen.set([]);
    this.warning.set('');
    this.reset();
  }
  move(page: number) {
    this.progress.set(false);
    this.page.set(page);
    window.scrollTo(0, 0);
  }
}
