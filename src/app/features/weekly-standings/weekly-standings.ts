import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, inject, input, signal } from '@angular/core';
import { TuiTable, TuiTablePagination, type TuiTablePaginationEvent } from '@taiga-ui/addon-table';
import { TuiButton, TuiLoader, TuiNotification } from '@taiga-ui/core';
import { LeaderboardService } from '../../services/leaderboard.service';

@Component({
  selector: 'cad-weekly-standings',
  imports: [DatePipe, DecimalPipe, TuiButton, TuiNotification, TuiTable, TuiTablePagination, TuiLoader],
  templateUrl: './weekly-standings.html',
  styleUrl: './weekly-standings.scss',
})
export class WeeklyStandingsFeature {
  preview = input(false);
  pageSize = 50;
  pageSizeOptions = [this.pageSize];
  private leaderboardService = inject(LeaderboardService);
  private requestedPage = signal(1);

  boardResource = this.leaderboardService.getHaarlemWeekResource(this.requestedPage);

  openPage(page: number) {
    this.requestedPage.set(page);
    this.boardResource.reload();
  }

  retry() {
    this.boardResource.reload();
  }

  onPagination({ page }: TuiTablePaginationEvent) {
    this.openPage(page + 1);
  }
}
