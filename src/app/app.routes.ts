import type { Routes } from '@angular/router';
import { HomeComponent } from '@pages/home/home.component';

// Keep the dashboard mounted so returning from a training preserves list filters.
export const routes: Routes = [
  {
    matcher: (segments) => {
      const [screen, id] = segments;
      if (
        !segments.length ||
        (segments.length === 1 &&
          ['trainingen', 'klassement', 'progressie', 'profiel'].includes(
            screen.path,
          )) ||
        (segments.length === 2 &&
          screen.path === 'trainingen' &&
          /^\d+$/.test(id.path) &&
          Number.isSafeInteger(+id.path))
      ) {
        return { consumed: segments };
      }
      return null;
    },
    component: HomeComponent,
  },
  { path: '**', redirectTo: '' },
];
