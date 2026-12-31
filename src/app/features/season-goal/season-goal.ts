import { FormsModule } from '@angular/forms';
import { TuiInputNumber } from '@taiga-ui/kit';
import { num } from '../../domain/training/analysis';
import { goalProgress } from '../../domain/training/season-goal';
import { Component, ChangeDetectionStrategy, computed, input, linkedSignal } from '@angular/core';
import { TuiTitle, TuiButton, TuiAppearance, TuiNotification } from '@taiga-ui/core';
import { TuiCardLarge } from '@taiga-ui/layout';
import { TuiProgressBar } from '@taiga-ui/kit';
@Component({
  selector: 'cad-season-goal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    TuiInputNumber,
    TuiTitle,
    TuiButton,
    TuiAppearance,
    TuiNotification,
    TuiCardLarge,
    TuiProgressBar,
  ],
  templateUrl: './season-goal.html',
})
export class SeasonGoal {
  code = input.required<string>();
  year = input.required<number>();
  distance = input.required<number>();
  incomplete = input(false);
  key = computed(() => 'cad.goal.' + this.code() + '.' + this.year());
  stored = computed(() => {
    const key = this.key();
    try {
      const value = Number(localStorage.getItem(key));
      return { value: goalProgress(0, value) ? value : 0, blocked: false };
    } catch {
      return { value: 0, blocked: true };
    }
  });
  blocked = computed(() => this.stored().blocked);
  goal = linkedSignal(() => this.stored().value);
  editing = linkedSignal({ source: this.key, computation: () => false });
  draft = linkedSignal(() => this.goal() || null);
  startEditing() {
    this.draft.set(this.goal() || null);
    this.editing.set(true);
  }
  error = linkedSignal<string>(() =>
    this.stored().blocked ? 'Browseropslag is geblokkeerd. Je kunt hier geen doel bewaren.' : '',
  );
  progress = computed(() => goalProgress(this.distance(), this.goal()));
  km(m: number) {
    return num(m / 1000, 3).replace(/,?0+$/, '');
  }
  save(event: Event, value: number | null) {
    event.preventDefault();
    if (value === null || !goalProgress(0, value)) {
      this.error.set('Vul een geldige afstand in.');
      return;
    }
    this.write(value);
  }
  write(value: number) {
    try {
      if (value) localStorage.setItem(this.key(), String(value));
      else localStorage.removeItem(this.key());
      this.goal.set(value);
      this.error.set('');
      this.editing.set(false);
    } catch {
      this.error.set('Wijziging niet opgeslagen. Controleer je browseropslag.');
    }
  }
}
