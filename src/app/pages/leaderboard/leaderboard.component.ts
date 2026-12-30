import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TuiLink, TuiTitle } from '@taiga-ui/core';
import { WeeklyStandingsFeature } from '../../features/weekly-standings/weekly-standings';

@Component({
  selector: 'cad-leaderboard',
  imports: [RouterLink, TuiLink, TuiTitle, WeeklyStandingsFeature],
  template: `
    <main>
      <a tuiLink routerLink="/">Terug naar overzicht</a>
      <section aria-labelledby="week-heading">
        <h1 tuiTitle id="week-heading">Weekklassement Haarlem</h1>
        <cad-weekly-standings />
      </section>
    </main>
  `,
})
export class LeaderboardComponent {}
