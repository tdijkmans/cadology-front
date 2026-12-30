import { DecimalPipe } from '@angular/common';
import { Component, input } from '@angular/core';
import type { StandingsRow } from '../../services/leaderboard.service';

@Component({
  selector: 'cad-standings-table',
  imports: [DecimalPipe],
  template: `
    <table aria-label="Weekklassement Haarlem op aantal rondes">
      <thead>
        <tr>
          <th scope="col">Plek</th>
          <th scope="col">Rijder</th>
          <th scope="col">Rondes</th>
          @if (showDistance()) {
            <th scope="col">km</th>
          }
        </tr>
      </thead>
      <tbody>
        @for (row of rows(); track row.pos) {
          <tr>
            <td>{{ row.rank }}</td>
            <td>
              <bdi>{{ row.name || '—' }}</bdi>
            </td>
            <td>{{ row.laps | number }}</td>
            @if (showDistance()) {
              <td>{{ row.metres / 1000 | number: '1.0-2' }}</td>
            }
          </tr>
        }
      </tbody>
    </table>
  `,
  styles: `
    table {
      width: 100%;
      border-collapse: collapse;
      font-variant-numeric: tabular-nums;
    }
    th,
    td {
      padding: 0.65rem 0.35rem;
      text-align: end;
      border-block-end: 1px solid var(--tui-border-normal);
    }
    :is(th, td):nth-child(2) {
      width: 100%;
      text-align: start;
      overflow-wrap: anywhere;
    }
  `,
})
export class StandingsTable {
  readonly rows = input.required<readonly StandingsRow[]>();
  readonly showDistance = input(false);
}
