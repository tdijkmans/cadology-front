import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { TuiLink, TuiRoot } from '@taiga-ui/core';

@Component({
  selector: 'cad-root',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, RouterOutlet, TuiLink, TuiRoot],
  template: `
    <tui-root>
      <nav aria-label="Hoofdnavigatie">
        <a tuiLink routerLink="/" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: true }">Overzicht</a>
        <a tuiLink routerLink="/weekklassement" routerLinkActive="active">Weekklassement</a>
        <a tuiLink routerLink="/profiel" routerLinkActive="active">Profiel</a>
      </nav>
      <router-outlet />
    </tui-root>
  `,
})
export class AppComponent {}
