import { AsyncPipe, DatePipe } from '@angular/common';
import { Component, inject, input } from '@angular/core';
import { TuiButton } from '@taiga-ui/core';
import {
  BehaviorSubject,
  catchError,
  map,
  of,
  startWith,
  switchMap,
} from 'rxjs';
import { StandingsTable } from '../../components/standings-table/standings-table';
import { LeaderboardService } from '../../services/leaderboard.service';

@Component({
  selector: 'cad-weekly-standings',
  imports: [AsyncPipe, DatePipe, StandingsTable, TuiButton],
  templateUrl: './weekly-standings.html',
})
export class WeeklyStandingsFeature {
  readonly preview = input(false);
  private readonly api = inject(LeaderboardService);
  private readonly requestedPage = new BehaviorSubject(1);

  protected readonly state = this.requestedPage.pipe(
    switchMap((page) =>
      this.api.getHaarlemWeek(page).pipe(
        map((board) => ({ status: 'ready' as const, board })),
        catchError(() => of({ status: 'error' as const })),
        startWith({ status: 'loading' as const }),
      ),
    ),
  );

  protected openPage(page: number) {
    this.requestedPage.next(page);
  }

  protected retry() {
    this.openPage(this.requestedPage.value);
  }
}
