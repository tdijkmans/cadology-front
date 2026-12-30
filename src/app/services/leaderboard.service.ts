import { httpResource } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { environment } from '../../environments/environment';

import type { StandingsQuery, WeeklyStandings } from './leaderboard.service.interface';

@Injectable({ providedIn: 'root' })
export class LeaderboardService {
  getStandingsResource(query: () => StandingsQuery) {
    return httpResource<WeeklyStandings>(() => {
      const request = query();
      const params = new URLSearchParams({
        rinkId: String(request.rinkId),
        period: request.period,
        metric: request.metric,
        page: String(request.page),
      });

      return `${environment.apiUrl}/standings?${params.toString()}`;
    });
  }

  getHaarlemWeekResource(page: () => number) {
    return this.getStandingsResource(() => ({
      rinkId: 2822,
      period: 'week',
      metric: 'laps',
      page: page(),
    }));
  }
}
