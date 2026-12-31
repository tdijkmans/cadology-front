import { httpResource } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { environment } from '../../environments/environment';

import type { Board, Point, Rink, StandingsQuery, WeeklyStandings } from './leaderboard.service.interface';

@Injectable({ providedIn: 'root' })
export class LeaderboardService {
  availableRinks(enabled: () => boolean) {
    return httpResource<{ rinks: Rink[] }>(() =>
      enabled() ? { url: environment.apiUrl + '/rinks', timeout: 10000 } : undefined,
    );
  }

  filteredBoard(body: () => Record<string, unknown> | undefined) {
    return httpResource<Board>(() => {
      const selection = body();
      return selection && { url: environment.apiUrl + '/standings', method: 'POST', body: selection, timeout: 20000 };
    });
  }

  rankHistory(body: () => Record<string, unknown> | undefined) {
    return httpResource<{ points: Point[] }>(() => {
      const selection = body();
      return (
        selection && {
          url: environment.apiUrl + '/standings/progress',
          method: 'POST',
          body: selection,
          timeout: 25000,
        }
      );
    });
  }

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
