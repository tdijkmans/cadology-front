import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { LOCALE_ID } from '@angular/core';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { provideTaiga } from '@taiga-ui/core';
import { vi } from 'vitest';

// jsdom has no layout engine. Browser runs use the native observer.
if (!globalThis.ResizeObserver) {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    },
  );
}

import { iceTheme } from './app/ice-theme';

export default [
  provideRouter([]),
  provideHttpClient(),
  provideHttpClientTesting(),
  provideNoopAnimations(),
  provideTaiga(),
  iceTheme,
  { provide: LOCALE_ID, useValue: 'nl' },
];
