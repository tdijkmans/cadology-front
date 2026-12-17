import { Component, computed, effect, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { read, TrainingStore } from './training-store';
import { clock, num } from './analysis';

interface Rider {
  rank: number;
  pos: number;
  score: number;
  mine: boolean;
  member: number | null;
  name: string | null;
  laps: number;
  metres: number;
}
export function riderName(name: string | null, local?: string) {
  // Older API deployments returned a shortened hash as the name.
  return (
    (name && !/^Rijder [A-F0-9]{8}$/i.test(name) ? name : local?.trim()) ||
    'Geen bordnaam'
  );
}

interface Point {
  day: string;
  rank: number;
}
interface Board {
  rows: Rider[];
  me: Rider | null;
  targets: Rider[];
  participants: number;
  updated: string | null;
  partial: boolean;
  start: string;
  end: string;
  processed: number;
  pending: number;
}
interface Group {
  name: string;
  codes: string[];
}
const today = () =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Amsterdam' }).format(
    new Date(),
  );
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
  if (metric === 'fastest')
    return num((me - target + 1) / 1000, 3) + ' s sneller';
  if (metric === 'speed') return num(target - me + 0.01, 2) + ' km/u sneller';
  if (metric === 'longest')
    return 'Meer dan ' + score(metric, target) + ' in één training';
  if (metric === 'distance')
    return 'Meer dan ' + score(metric, target - me) + ' extra';
  const n = target - me + 1;
  const units = {
    laps: ['ronde', 'rondes'],
    days: ['schaatsdag', 'schaatsdagen'],
    activities: ['training', 'trainingen'],
  };
  return n + ' ' + units[metric][Number(n !== 1)] + ' extra';
}
@Component({ selector: 'cad-standings', templateUrl: './standings.html' })
export class Standings {
  private http = inject(HttpClient);
  store = inject(TrainingStore);
  periods = [
    ['day', 'Dag'],
    ['week', 'Week'],
    ['month', 'Maand'],
    ['season', 'Seizoen'],
    ['custom', 'Eigen periode'],
  ];
  metrics = Object.entries(metrics);
  metric = signal<Metric>('laps');
  period = signal('week');
  date = signal(today());
  until = signal(today());
  max = today();
  page = signal(1);
  private jumpToSelf = false;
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
  progressError = signal(false);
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
    return [
      ...new Set([
        this.store.code(),
        ...(group ? group.codes.filter((code) => all.includes(code)) : all),
      ]),
    ];
  });
  filters = computed(() => ({
    rinkId: 2822,
    period: this.period(),
    date: this.date(),
    until: this.until(),
    metric: this.metric(),
    mine: this.store.code(),
    members: this.members(),
    refresh: this.reload(),
  }));
  constructor() {
    effect((cleanup) => {
      const data = this.filters();
      this.message.set('');
      this.board.set(null);
      if (
        !data.date ||
        (data.period === 'custom' &&
          (!data.until ||
            data.date > data.until ||
            Date.parse(data.until) - Date.parse(data.date) > 365 * 86400000))
      ) {
        this.message.set('Kies een geldige periode van maximaal 366 dagen.');
        return;
      }
      if (data.members.length > 50) {
        this.message.set('Selecteer maximaal 50 transponders.');
        return;
      }
      const request = this.http
        .post<Board>(
          environment.apiUrl + '/standings',
          { ...data, page: this.page() },
          { timeout: 20000 },
        )
        .subscribe({
          next: (b) => {
            if (!Array.isArray(b?.rows))
              this.message.set('Onverwacht antwoord van de server.');
            else if (!b.updated)
              this.message.set('Er zijn nog geen trainingen gesynchroniseerd.');
            else {
              this.board.set(b);
              if (this.jumpToSelf)
                requestAnimationFrame(() =>
                  document
                    .getElementById('my-rank')
                    ?.scrollIntoView({ block: 'center' }),
                );
              this.jumpToSelf = false;
            }
          },
          error: (e) =>
            this.message.set(
              e.status === 503
                ? 'De synchronisatie voor Haarlem is nog niet ingesteld.'
                : 'Laden mislukt. Controleer je selectie en probeer opnieuw.',
            ),
        });
      cleanup(() => request.unsubscribe());
    });
    effect((cleanup) => {
      const data = this.filters();
      this.points.set([]);
      this.progressError.set(false);
      if (!this.progress() || !this.board()?.me) return;
      const request = this.http
        .post<{ points: Point[] }>(
          environment.apiUrl + '/standings/progress',
          data,
          { timeout: 25000 },
        )
        .subscribe({
          next: (r) => this.points.set(r.points),
          error: () => this.progressError.set(true),
        });
      cleanup(() => request.unsubscribe());
    });
  }
  name(r: Rider) {
    const chip = this.store
      .chips()
      .find((c) => c.code === this.members()[(r.member ?? 0) - 1]);
    return riderName(r.name, r.mine ? this.store.active()?.name : chip?.name);
  }
  reset() {
    this.page.set(1);
    this.progress.set(false);
  }
  toggle(code: string) {
    this.chosen.update((list) =>
      list.includes(code) ? list.filter((c) => c !== code) : [...list, code],
    );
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
    this.group.set(remove ? 'Iedereen' : name);
    this.editing.set(false);
    this.draft.set('');
    this.chosen.set([]);
    this.warning.set('');
    this.reset();
  }
  move(page: number) {
    this.page.set(page);
    window.scrollTo(0, 0);
  }
  jump(pos: number) {
    const page = Math.ceil(pos / 50);
    if (this.page() === page)
      document.getElementById('my-rank')?.scrollIntoView({ block: 'center' });
    else {
      this.jumpToSelf = true;
      this.move(page);
    }
  }
}
