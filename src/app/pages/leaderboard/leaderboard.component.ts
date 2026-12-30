import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TuiLink, TuiTitle } from '@taiga-ui/core';
import { WeeklyStandingsFeature } from '../../features/weekly-standings/weekly-standings';

@Component({
  selector: 'cad-leaderboard',
  imports: [RouterLink, TuiLink, TuiTitle, WeeklyStandingsFeature],
  templateUrl: './leaderboard.component.html',
})
export class LeaderboardComponent {}
