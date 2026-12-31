import { RouterLinkActive } from '@angular/router';
import { Component, ChangeDetectionStrategy, inject } from '@angular/core';
import { TrainingWorkspace } from '../../features/training/training-workspace';
import { TuiTitle, TuiButton, TuiLink, TuiAppearance, TuiNotification } from '@taiga-ui/core';
import { TuiCardLarge } from '@taiga-ui/layout';
import { RouterLink } from '@angular/router';
import { WeeklyStandingsFeature } from '../../features/weekly-standings/weekly-standings';
import { Standings } from '../../features/standings/standings';
import { TrainingHistory } from '../../features/training-history/training-history';
import { TrainingDetail } from '../../features/training-detail/training-detail';
import { SeasonProgress } from '../../features/season-progress/season-progress';
import { TransponderManagerFeature } from '../../features/transponder-manager/transponder-manager';
@Component({
  selector: 'cad-dashboard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLinkActive,
    TuiTitle,
    TuiButton,
    TuiLink,
    TuiAppearance,
    TuiNotification,
    TuiCardLarge,
    RouterLink,
    WeeklyStandingsFeature,
    Standings,
    TrainingHistory,
    TrainingDetail,
    SeasonProgress,
    TransponderManagerFeature,
  ],
  providers: [TrainingWorkspace],
  templateUrl: './dashboard.component.html',
})
export class DashboardComponent {
  readonly vm = inject(TrainingWorkspace);
}
