import type { Routes } from '@angular/router';
import { DashboardComponent } from '@pages/dashboard/dashboard.component';

export const routes: Routes = [
  {
    path: '',
    component: DashboardComponent,
  },
  {
    path: 'weekklassement',
    loadComponent: () =>
      import('@pages/leaderboard/leaderboard.component').then(
        (m) => m.LeaderboardComponent,
      ),
  },
  { path: '**', redirectTo: '' },
];
