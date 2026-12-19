import { Component, computed, input, linkedSignal } from '@angular/core';
import { num, valid } from './analysis';

export function goalProgress(metres: number, km: number) {
  const target = Math.round(km * 1000);
  if (target <= 0 || !Number.isSafeInteger(target) || !valid(km)) return null;
  const done = Math.round(metres);
  const percent = Math.floor((done * 100) / target);
  return {
    percent,
    remaining: Math.max(target - done, 0),
    extra: Math.max(done - target, 0),
    milestone: [100, 75, 50, 25].find((n) => percent >= n) ?? 0,
  };
}

@Component({
  selector: 'cad-season-goal',
  template: `
    <section class="season-goal">
      <div class="row wrap">
        <h2>Seizoensdoel</h2>
        <small>{{ year() }} / {{ year() + 1 }} · alle banen</small>
      </div>
      @if (progress(); as g) {
        <div class="row wrap">
          <strong>{{ km(distance()) }} van {{ km(goal() * 1000) }} km</strong
          ><b>{{ g.percent }}%</b>
        </div>
        <progress
          aria-label="Seizoensdoel"
          max="100"
          [value]="g.percent"
        ></progress>
        <p>
          @if (g.extra) {
            Doel gehaald · {{ km(g.extra) }} km extra
          } @else if (!g.remaining) {
            Doel gehaald
          } @else {
            @if (g.milestone) {
              {{ g.milestone }}% gehaald ·
            }
            Nog {{ km(g.remaining) }} km
          }
        </p>
      } @else {
        <p>{{ km(distance()) }} km gereden dit seizoen.</p>
      }
      @if (incomplete()) {
        <small
          >Voorlopig totaal van de geladen trainingen met bekende
          afstand.</small
        >
      }
      @if (!blocked()) {
        @if (editing()) {
          <form (submit)="save($event, field.valueAsNumber)">
            <label
              >Afstandsdoel in km<input
                #field
                type="number"
                inputmode="decimal"
                min="0.001"
                step="0.001"
                required
                [value]="goal() || ''"
            /></label>
            <div class="row wrap">
              <button class="primary">Bewaren</button>
              <button type="button" class="link" (click)="editing.set(false)">
                Annuleren
              </button>
            </div>
          </form>
        } @else {
          <div class="row wrap">
            <button class="link" (click)="editing.set(true)">
              {{ goal() ? 'Doel aanpassen' : 'Afstandsdoel instellen' }}
            </button>
            @if (goal()) {
              <button class="danger" (click)="write(0)">Doel wissen</button>
            }
          </div>
        }
        <small>Alleen op dit apparaat, per transponder en seizoen.</small>
      }
      @if (error()) {
        <p role="alert">{{ error() }}</p>
      }
    </section>
  `,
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
  error = linkedSignal<string>(() =>
    this.stored().blocked
      ? 'Browseropslag is geblokkeerd. Je kunt hier geen doel bewaren.'
      : '',
  );
  progress = computed(() => goalProgress(this.distance(), this.goal()));
  km(m: number) {
    return num(m / 1000, 3).replace(/,?0+$/, '');
  }
  save(event: Event, value: number) {
    event.preventDefault();
    if (!goalProgress(0, value)) {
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
