import { DecimalPipe } from '@angular/common';
import { Component, input } from '@angular/core';
import type { StandingsRow } from '../../services/leaderboard.service';

@Component({
  selector: 'cad-standings-table',
  imports: [DecimalPipe],
  templateUrl: './standings-table.html',
  styleUrl: './standings-table.scss',
})
export class StandingsTable {
  readonly rows = input.required<readonly StandingsRow[]>();
  readonly showDistance = input(false);
}
