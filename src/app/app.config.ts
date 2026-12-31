import localeNl from '@angular/common/locales/nl';
import { type ApplicationConfig, LOCALE_ID, provideZoneChangeDetection, signal } from '@angular/core';

import { provideRouter } from '@angular/router';
import { TUI_DUTCH_LANGUAGE, TUI_LANGUAGE } from '@taiga-ui/i18n';

import { registerLocaleData } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { provideTaiga } from '@taiga-ui/core';
import { iceTheme } from './ice-theme';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(routes),
    provideHttpClient(),

    { provide: LOCALE_ID, useValue: 'nl' },
    provideTaiga({}),
    iceTheme,
    {
      provide: TUI_LANGUAGE,
      useValue: signal(TUI_DUTCH_LANGUAGE),
    },
  ],
};

registerLocaleData(localeNl, 'nl');
