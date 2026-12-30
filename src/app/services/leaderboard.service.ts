import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { environment } from '../../environments/environment';

export interface StandingsRow {
  rank: number;
  pos: number;
  name: string | null;
  laps: number;
  metres: number;
}

export interface WeeklyStandings {
  rows: StandingsRow[];
  start: string;
  end: string;
  page: number;
  participants: number;
  updated: string | null;
  partial: boolean;
}

@Injectable({ providedIn: 'root' })
export class LeaderboardService {
  private readonly http = inject(HttpClient);

  getHaarlemWeek(page: number) {
    return this.http.get<WeeklyStandings>(`${environment.apiUrl}/standings`, {
      params: { rinkId: 2822, period: 'week', metric: 'laps', page },
    });
  }
}
