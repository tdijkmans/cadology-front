import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TuiLink, TuiTitle } from '@taiga-ui/core';
import { WeeklyStandingsFeature } from '../../features/weekly-standings/weekly-standings';

@Component({
  selector: 'cad-dashboard',
  imports: [RouterLink, TuiLink, TuiTitle, WeeklyStandingsFeature],
  template: `
    <main>
      <h1 tuiTitle>Mijn IJstijden</h1>
      <section aria-labelledby="week-heading">
        <h2 tuiTitle id="week-heading">Weekklassement Haarlem</h2>
        <cad-weekly-standings [preview]="true" />
        <a tuiLink routerLink="/weekklassement">Volledig weekklassement</a>
      </section>
    </main>
  `,
})
export class DashboardComponent {}
