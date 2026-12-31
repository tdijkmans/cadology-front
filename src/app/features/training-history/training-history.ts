import { TuiSelect } from '@taiga-ui/kit';
import { Component, ChangeDetectionStrategy, inject } from '@angular/core';
import { TrainingWorkspace } from '../training/training-workspace';
import { TuiTitle, TuiButton, TuiAppearance, TuiTextfield, TuiInput } from '@taiga-ui/core';
import { TuiCardLarge } from '@taiga-ui/layout';
import { FormsModule } from '@angular/forms';
@Component({
  selector: 'cad-training-history',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TuiSelect, TuiTitle, TuiButton, TuiAppearance, TuiTextfield, TuiInput, TuiCardLarge, FormsModule],
  templateUrl: './training-history.html',
})
export class TrainingHistory {
  protected readonly vm = inject(TrainingWorkspace);
}
