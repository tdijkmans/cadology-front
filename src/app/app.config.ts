import localeNl from '@angular/common/locales/nl';
import {
  type ApplicationConfig,
  LOCALE_ID,
  provideZoneChangeDetection,
} from '@angular/core';
import { provideRouter } from '@angular/router';

import { registerLocaleData } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { provideTaiga } from '@taiga-ui/core';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(routes),
    provideHttpClient(),
    provideTaiga({
      fontScaling: true,
      scrollbars: 'custom',
      apis: 'stable',
    }),
    { provide: LOCALE_ID, useValue: 'nl' },
  ],
};

registerLocaleData(localeNl, 'nl');
