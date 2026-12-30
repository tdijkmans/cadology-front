import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TuiLink, TuiTitle } from '@taiga-ui/core';
import { TransponderManagerFeature } from '../../features/transponder-manager/transponder-manager';
import { WeeklyStandingsFeature } from '../../features/weekly-standings/weekly-standings';

@Component({
  selector: 'cad-dashboard',
  imports: [RouterLink, TuiLink, TuiTitle, TransponderManagerFeature, WeeklyStandingsFeature],
  templateUrl: './dashboard.component.html',
})
export class DashboardComponent {}
