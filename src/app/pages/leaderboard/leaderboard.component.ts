import { AsyncPipe, DecimalPipe, CommonModule } from '@angular/common';
import { Component, inject, type OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TuiButton, TuiLoader, TuiTitle } from '@taiga-ui/core';
import { Observable, of } from 'rxjs';
import { catchError, map, startWith } from 'rxjs/operators';
import {
  LeaderboardResponse,
  LeaderboardService,
} from '@services/leaderboard.service';

interface LoadingState {
  loading: boolean;
  error: string | null;
  data: LeaderboardResponse | null;
}

@Component({
  selector: 'cad-leaderboard',
  standalone: true,
  imports: [
    AsyncPipe,
    DecimalPipe,
    CommonModule,
    RouterLink,
    TuiButton,
    TuiLoader,
    TuiTitle,
  ],
  template: `
    <div class="cad-layout">
      <div class="cad-header">
        <div class="header-top">
          <h1 tuiTitle>🏆 Weekklassement Haarlem</h1>
          <button
            tuiButton
            appearance="secondary"
            size="m"
            [routerLink]="['/']"
          >
            ← Terug
          </button>
        </div>
        <p class="header-subtitle" *ngIf="(state$ | async)?.data as data">
          Week: {{ data.period.start }} tot {{ data.period.end }}
        </p>
      </div>

      <div class="cad-content">
        <ng-container *ngIf="state$ | async as state">
          <div class="loader-container" *ngIf="state.loading">
            <tui-loader size="m" />
          </div>

          <div class="error-message" *ngIf="state.error">
            Fout bij laden: {{ state.error }}
          </div>

          <div
            class="leaderboard-container"
            *ngIf="state.data && !state.loading"
          >
            <table class="leaderboard-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Naam</th>
                  <th>Laps</th>
                  <th>Afstand (km)</th>
                  <th>Snelste (km/h)</th>
                  <th class="hidden-mobile">Activiteiten</th>
                </tr>
              </thead>
              <tbody>
                <tr
                  *ngFor="let entry of state.data.leaderboard; let i = index"
                  [class.top-entry]="i < 3"
                >
                  <td class="rank-cell">
                    <span class="rank-badge" *ngIf="i < 3">{{ i + 1 }}</span>
                    <span *ngIf="i >= 3">{{ i + 1 }}</span>
                  </td>
                  <td class="name-cell">{{ entry.name }}</td>
                  <td>{{ entry.laps }}</td>
                  <td>{{ entry.distance / 1000 | number: '1.1-1' }}</td>
                  <td>{{ entry.speed | number: '1.1-1' }}</td>
                  <td class="hidden-mobile">{{ entry.activities }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </ng-container>
      </div>
    </div>
  `,
  styles: `
    .cad-layout {
      display: flex;
      flex-direction: column;
      height: 100vh;
    }

    .cad-header {
      padding: 1rem;
      border-bottom: 1px solid var(--tui-border-normal);
      background-color: var(--tui-background-primary);
    }

    .cad-header h1 {
      margin: 0;
      color: var(--tui-primary);
    }

    .header-top {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 1rem;
    }

    .header-subtitle {
      margin: 0.5rem 0 0 0;
      font-size: 0.875rem;
      color: var(--tui-text-secondary);
    }

    .cad-content {
      flex: 1;
      overflow-y: auto;
      padding: 1.5rem;
    }

    .loader-container {
      display: flex;
      justify-content: center;
      padding: 2rem;
    }

    .error-message {
      padding: 1rem;
      background-color: var(--tui-error-bg);
      border-left: 4px solid var(--tui-error);
      color: var(--tui-error);
      border-radius: 4px;
    }

    .leaderboard-container {
      background-color: var(--tui-background-primary);
      border: 1px solid var(--tui-border-normal);
      border-radius: 8px;
      overflow: hidden;
    }

    .leaderboard-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.95rem;
    }

    .leaderboard-table thead {
      background-color: var(--tui-background-tertiary);
      border-bottom: 2px solid var(--tui-border-normal);
    }

    .leaderboard-table th {
      padding: 0.75rem;
      text-align: left;
      font-weight: 600;
      color: var(--tui-text-primary);
    }

    .leaderboard-table td {
      padding: 0.75rem;
      border-bottom: 1px solid var(--tui-border-normal);
    }

    .leaderboard-table tbody tr:hover {
      background-color: var(--tui-background-secondary);
    }

    .leaderboard-table tbody tr.top-entry {
      background-color: rgba(14, 165, 233, 0.05);
    }

    .rank-cell {
      width: 60px;
      text-align: center;
      font-weight: 600;
    }

    .rank-badge {
      display: inline-block;
      width: 28px;
      height: 28px;
      line-height: 28px;
      text-align: center;
      background-color: var(--tui-primary);
      color: white;
      border-radius: 50%;
      font-size: 0.875rem;
      font-weight: 700;
    }

    .name-cell {
      font-weight: 500;
      color: var(--tui-text-primary);
    }

    .hidden-mobile {
      display: table-cell;
    }

    @media (max-width: 768px) {
      .cad-header {
        padding: 0.75rem;
      }

      .header-top {
        flex-direction: column;
        align-items: flex-start;
      }

      .header-top h1 {
        font-size: 1.25rem;
      }

      .cad-content {
        padding: 1rem;
      }

      .leaderboard-table {
        font-size: 0.85rem;
      }

      .leaderboard-table th,
      .leaderboard-table td {
        padding: 0.5rem;
      }

      .hidden-mobile {
        display: none;
      }
    }
  `,
})
export class LeaderboardComponent implements OnInit {
  private leaderboardService = inject(LeaderboardService);

  state$!: Observable<LoadingState>;

  ngOnInit() {
    this.state$ = this.leaderboardService.getWeeklyLeaderboard('haarlem').pipe(
      map((data) => ({ loading: false, error: null, data })),
      catchError((error) => {
        const errorMsg =
          error.error?.message || error.message || 'Kon gegevens niet laden';
        return of({ loading: false, error: errorMsg, data: null });
      }),
      startWith({ loading: true, error: null, data: null }),
    );
  }
}
