import { TuiSelect } from '@taiga-ui/kit';
import { Component, ChangeDetectionStrategy, inject } from '@angular/core';
import { TrainingWorkspace } from '../training/training-workspace';
import { TuiTitle, TuiButton, TuiAppearance } from '@taiga-ui/core';
import { TuiCardLarge } from '@taiga-ui/layout';
import { FormsModule } from '@angular/forms';
import { TuiBarChart } from '@taiga-ui/addon-charts';
import { SeasonGoal } from '../season-goal/season-goal';
import { TrainingCharts } from '../training-charts/training-charts';
@Component({
  selector: 'cad-season-progress',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TuiSelect,
    TuiTitle,
    TuiButton,
    TuiAppearance,
    TuiCardLarge,
    FormsModule,
    TuiBarChart,
    SeasonGoal,
    TrainingCharts,
  ],
  templateUrl: './season-progress.html',
})
export class SeasonProgress {
  protected readonly vm = inject(TrainingWorkspace);
}
