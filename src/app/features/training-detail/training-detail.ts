import { TuiInputNumber } from '@taiga-ui/kit';
import { TuiSelect } from '@taiga-ui/kit';
import { Component, ChangeDetectionStrategy, inject } from '@angular/core';
import { TrainingWorkspace } from '../training/training-workspace';
import { TuiTitle, TuiButton, TuiLink, TuiAppearance, TuiTextfield, TuiNotification } from '@taiga-ui/core';
import { TuiCardLarge } from '@taiga-ui/layout';
import { TuiTable } from '@taiga-ui/addon-table';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TuiBarChart } from '@taiga-ui/addon-charts';
import { TuiTextarea } from '@taiga-ui/kit';
import { SeasonGoal } from '../season-goal/season-goal';
import { Standings } from '../standings/standings';
import { LapChart } from '../lap-chart/lap-chart';
import { TrainingCharts } from '../training-charts/training-charts';
@Component({
  selector: 'cad-training-detail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TuiInputNumber,
    TuiSelect,
    TuiTitle,
    TuiButton,
    TuiLink,
    TuiAppearance,
    TuiTextfield,
    TuiNotification,
    TuiCardLarge,
    TuiTable,
    FormsModule,
    RouterLink,
    TuiBarChart,
    TuiTextarea,
    SeasonGoal,
    Standings,
    LapChart,
    TrainingCharts,
  ],
  templateUrl: './training-detail.html',
})
export class TrainingDetail {
  protected readonly vm = inject(TrainingWorkspace);
}
