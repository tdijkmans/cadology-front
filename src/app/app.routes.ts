import type { Routes } from '@angular/router';

// Keep the dashboard mounted so returning from a training preserves list filters.
export const routes: Routes = [
  { path: 'profiel', loadComponent: () => import('./pages/profile/profile.component').then((m) => m.ProfileComponent) },
  {
    path: 'weekklassement',
    loadComponent: () => import('./pages/leaderboard/leaderboard.component').then((m) => m.LeaderboardComponent),
  },
  {
    matcher: (segments) => {
      const [screen, id] = segments;
      if (
        !segments.length ||
        (segments.length === 1 && ['trainingen', 'klassement', 'progressie'].includes(screen.path)) ||
        (segments.length === 2 &&
          screen.path === 'trainingen' &&
          /^\d+$/.test(id.path) &&
          Number.isSafeInteger(+id.path))
      ) {
        return { consumed: segments };
      }
      return null;
    },
    loadComponent: () => import('./pages/dashboard/dashboard.component').then((m) => m.DashboardComponent),
  },
  { path: '**', redirectTo: '' },
];
