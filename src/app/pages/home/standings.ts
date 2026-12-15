import { Component, computed, effect, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { TrainingStore } from './training-store';

const rinks = [
  ['Alkmaar', 2409],
  ['Assen', 12],
  ['Breda', 3111],
  ['Den Haag', 2392],
  ['Deventer', 2052],
  ['Eindhoven', 3279],
  ['Geleen', 304668569],
  ['Haarlem', 2822],
  ['Hoorn', 3689],
  ['Jaap Eden', 2040],
  ['Kardinge', 2427],
  ['Leeuwarden', 2381],
  ['Leiden', 3930],
  ['Nijmegen', 1052],
  ['Rotterdam', 2033],
  ['Thialf', 2497],
  ['Tilburg', 2838],
  ['Twente', 456],
  ['Utrecht', 1061],
] as const;
interface Rider {
  rank: number;
  name: string;
  laps: number;
  today: number;
  mine: boolean;
}
interface Board {
  total: number;
  time: string;
  rows: Rider[];
}

export function ranking(rows: Rider[], daily: boolean) {
  if (!daily) return rows.map((r) => ({ ...r, score: r.laps }));
  let rank = 0;
  return rows
    .filter((r) => r.today > 0)
    .sort((a, b) => b.today - a.today)
    .map((r, i, list) => {
      if (r.today !== list[i - 1]?.today) rank = i + 1;
      return { ...r, rank, score: r.today };
    });
}
export function goals(rows: ReturnType<typeof ranking>) {
  const me = rows.find((r) => r.mine);
  if (!me) return [];
  const previous = rows
    .slice()
    .reverse()
    .find((r) => r.score > me.score);
  const target = [10, 25, 100].find((n) => me.rank > n);
  const ahead = target ? rows[target - 1] : undefined;
  const result: string[] = [];
  if (previous)
    result.push(
      previous.score -
        me.score +
        1 +
        ' rondes om ' +
        previous.name +
        ' voorbij te gaan',
    );
  if (ahead)
    result.push(
      ahead.score - me.score + 1 + ' rondes voor een plek in de top ' + target,
    );
  return result;
}
@Component({
  selector: 'cad-standings',
  templateUrl: './standings.html',
})
export class Standings {
  private http = inject(HttpClient);
  private store = inject(TrainingStore);
  rinks = rinks;
  rink = signal<string>(
    rinks.find(([name]) =>
      this.store
        .activity()
        ?.location.toLowerCase()
        .includes(name.toLowerCase()),
    )?.[0] ?? 'Leiden',
  );
  daily = signal(false);
  board = signal<Board | null>(null);
  failed = signal(false);
  search = signal('');
  reload = signal(0);
  rows = computed(() => ranking(this.board()?.rows ?? [], this.daily()));
  me = computed(() => this.rows().find((r) => r.mine));
  targets = computed(() => goals(this.rows()));
  visible = computed(() => {
    const query = this.search().trim().toLowerCase();
    return this.rows().filter(
      (r) =>
        r.name.toLowerCase().includes(query) ||
        (r.mine && 'jij'.includes(query)),
    );
  });
  source = computed(
    () =>
      'https://www.vinksite.com/MeesteRonden.htm?' +
      encodeURIComponent(this.rink()) +
      '&long=true',
  );
  constructor() {
    effect((cleanup) => {
      this.reload();
      const id = rinks.find(([name]) => name === this.rink())?.[1];
      this.board.set(null);
      this.failed.set(false);
      this.search.set('');
      const request = this.http
        .get<Board>(environment.apiUrl + '/standings/' + id, {
          params: { mine: this.store.code() },
          timeout: 15000,
        })
        .subscribe({
          next: (b) => {
            if (Array.isArray(b?.rows)) this.board.set(b);
            else this.failed.set(true);
          },
          error: () => this.failed.set(true),
        });
      cleanup(() => request.unsubscribe());
    });
  }
  jump() {
    this.search.set('');
    requestAnimationFrame(() =>
      document.getElementById('my-rank')?.scrollIntoView({ block: 'center' }),
    );
  }
}
