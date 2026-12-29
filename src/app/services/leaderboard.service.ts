import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { environment } from '@environment/environment';
import { Observable } from 'rxjs';

export interface LeaderboardEntry {
  name: string;
  laps: number;
  distance: number;
  fastest: number;
  speed: number;
  activities: number;
  days: number;
  longest: number;
}

export interface LeaderboardResponse {
  leaderboard: LeaderboardEntry[];
  period: {
    start: string;
    end: string;
  };
}

@Injectable({
  providedIn: 'root',
})
export class LeaderboardService {
  private http = inject(HttpClient);

  getWeeklyLeaderboard(
    location = 'haarlem',
    date?: string,
  ): Observable<LeaderboardResponse> {
    const params: Partial<Record<string, string>> = {
      location,
      period: 'week',
    };

    if (date) {
      params['date'] = date;
    }

    return this.http.get<LeaderboardResponse>(
      `${environment.apiUrl}/standings`,
      { params: params as Record<string, string> },
    );
  }
}
