import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { catchError, map, of, Subscription } from 'rxjs';
import type {
  Activity,
  SeasonsResponse,
  Season,
} from '@services/dataservice/data.interface';
import type { Check } from '@services/instruction/instruction.interface';
import { environment } from '../../../environments/environment';
import { Block, seasonYear, valid } from '../../domain/training/analysis';

interface Chip {
  code: string;
  name: string;
}
interface Journal {
  note: string;
  ratings: Record<number, number>;
  blocks?: Block[];
}
export function read<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') ?? fallback;
  } catch {
    return fallback;
  }
}
const oldChip = () => read<string>('chipCode', '');
const chipPattern = /^[A-Z0-9_-]{1,64}$/i;
const sides = ['current', 'previous'] as const;
interface Load {
  rows: Activity[];
  pending: boolean;
  message: string;
}
const empty = (): Load => ({ rows: [], pending: false, message: '' });

@Injectable({ providedIn: 'root' })
export class TrainingStore {
  private http = inject(HttpClient);
  private requests = new Subscription();
  private cache = new Map<string, { until: number; rows: Activity[] }>();
  private initial = oldChip();
  chips = signal<Chip[]>(
    read<Chip[]>(
      'cad.chips',
      chipPattern.test(this.initial) ? [{ code: this.initial, name: '' }] : [],
    ),
  );
  code = signal(
    this.chips().find((c) => c.code === this.initial)?.code ??
      this.chips()[0]?.code ??
      '',
  );
  active = computed(() => this.chips().find((c) => c.code === this.code()));
  current = signal(empty());
  previous = signal(empty());
  busy = computed(() => this.current().pending || this.previous().pending);
  rows = computed(() => [...this.current().rows, ...this.previous().rows]);
  selected = signal<number | null>(null);
  activity = computed(
    () =>
      this.rows().find((a) => a.activityId === this.selected()) ??
      (this.current().pending ? undefined : this.rows()[0])!,
  );
  invalid = signal('');
  storageError = signal(false);
  private changes = signal(0);
  journal = computed(() => this.readEntry(this.activity()?.activityId));
  legacyNotes = read<string[]>('notes', []);
  private legacy = new Map<number, Check[]>(
    read<[number, Check[]][]>('cad-checklist', []),
  );

  constructor() {
    if (this.code()) this.load();
  }
  private save(key: string, value: unknown) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch {
      this.storageError.set(true);
      return false;
    }
  }
  readEntry(id: number | undefined): Journal {
    this.changes();
    const ratings = Object.fromEntries(
      (this.legacy.get(id ?? -1) ?? []).map((c) => [c.checkId, c.value]),
    );
    return read('cad.entry.' + this.code() + '.' + id, {
      note: '',
      ratings,
    } as Journal);
  }
  update(entry: Partial<Journal>) {
    const id = this.activity()?.activityId;
    if (
      id &&
      this.save('cad.entry.' + this.code() + '.' + id, {
        ...this.journal(),
        ...entry,
      })
    )
      this.changes.update((v) => v + 1);
  }
  add(raw: string, name: string) {
    const code = raw.trim().toUpperCase();
    if (!chipPattern.test(code)) {
      this.invalid.set(
        'Gebruik een transpondercode met letters, cijfers, - of _.',
      );
      return false;
    }
    const existing = this.chips().find((c) => c.code.toUpperCase() === code);
    if (!existing) {
      this.chips.update((list) => [...list, { code, name: name.trim() }]);
      this.save('cad.chips', this.chips());
    }
    this.switchTo(existing?.code ?? code);
    return true;
  }
  rename(code: string, name: string) {
    this.chips.update((list) =>
      list.map((c) => (c.code === code ? { code, name: name.trim() } : c)),
    );
    this.save('cad.chips', this.chips());
  }
  remove(code: string) {
    const groups = read<{ name: string; codes: string[] }[]>('cad.groups', []);
    if (groups.length)
      this.save(
        'cad.groups',
        groups.map((g) => ({ ...g, codes: g.codes.filter((c) => c !== code) })),
      );
    this.chips.update((list) => list.filter((c) => c.code !== code));
    this.save('cad.chips', this.chips());
    for (const key of this.cache.keys()) {
      if (key.startsWith(code + '.')) this.cache.delete(key);
    }
    if (this.code() === code) this.switchTo(this.chips()[0]?.code ?? '');
  }
  switchTo(code: string) {
    this.invalid.set('');
    this.code.set(code);
    this.save('chipCode', code);
    this.selected.set(null);
    this.load();
  }
  load(force = false) {
    this.requests.unsubscribe();
    this.requests = new Subscription();
    const code = this.code();
    for (const side of sides) {
      const state = this[side];
      if (!code) {
        state.set(empty());
        continue;
      }
      const key = [code, seasonYear(), side].join('.');
      const cached = this.cache.get(key);
      if (!force && cached && cached.until > Date.now()) {
        state.set({ ...empty(), rows: cached.rows });
        continue;
      }
      state.set({ ...empty(), pending: true });
      const url =
        environment.apiUrl + '/' + side + '/' + encodeURIComponent(code);
      const request = (summary = false) =>
        this.http
          .get<SeasonsResponse>(url + (summary ? '?summary=1' : ''), {
            timeout: 65000,
          })
          .pipe(
            map((res) => {
              const season: Season =
                side === 'current'
                  ? 'currentSeasonActivities'
                  : 'previousSeasonActivities';
              if (
                res.meta?.chipCode !== code ||
                res.type !== season ||
                !Array.isArray(res.data)
              )
                throw Error('Onverwacht antwoord');
              const rows = res.data
                .map((a) => ({
                  ...a,
                  season,
                  location: a.location?.trim() || 'Onbekende baan',
                  trackLength: valid(a.trackLength) ? a.trackLength : 0,
                  laps: a.laps ?? [],
                }))
                .sort(
                  (a, b) => +new Date(b.startTime) - +new Date(a.startTime),
                );
              if (
                rows.some(
                  (a) =>
                    !Number.isFinite(+new Date(a.startTime)) ||
                    !a.bestLap ||
                    !Array.isArray(a.laps),
                )
              )
                throw Error('Ongeldige training');
              if (!summary)
                this.cache.set(key, { rows, until: Date.now() + 900000 });
              return {
                ...empty(),
                rows,
                message: summary
                  ? 'Alleen totalen beschikbaar. De rondetijden overschrijden de downloadlimiet.'
                  : '',
              };
            }),
          );
      this.requests.add(
        request()
          .pipe(
            catchError((err: HttpErrorResponse) => {
              if (
                err.status === 502 &&
                String(err.error?.message).includes('summary=1')
              )
                return request(true);
              return of({
                ...empty(),
                message:
                  err.status === 404
                    ? 'Geen gegevens gevonden voor deze code.'
                    : 'Ophalen mislukt. Controleer je verbinding of probeer het opnieuw.',
              });
            }),
          )
          .subscribe({
            next: (result) => state.set(result),
            error: () => state.set({ ...empty(), message: 'Ophalen mislukt.' }),
          }),
      );
    }
  }
}
