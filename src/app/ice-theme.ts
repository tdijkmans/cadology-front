import { signal, type FactoryProvider } from '@angular/core';
import { TUI_DARK_MODE } from '@taiga-ui/core';

export const iceTheme: FactoryProvider = {
  provide: TUI_DARK_MODE,
  useFactory: () => {
    const dark = signal(false);
    return Object.assign(dark, { reset: () => dark.set(false) });
  },
};
