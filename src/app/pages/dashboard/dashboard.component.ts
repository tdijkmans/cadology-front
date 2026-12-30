import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TuiLink, TuiTitle } from '@taiga-ui/core';
import { WeeklyStandingsFeature } from '../../features/weekly-standings/weekly-standings';

@Component({
  selector: 'cad-dashboard',
  imports: [RouterLink, TuiLink, TuiTitle, WeeklyStandingsFeature],
  templateUrl: './dashboard.component.html',
})
export class DashboardComponent {}
