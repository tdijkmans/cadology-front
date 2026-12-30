export type StandingsRow = {
  rank: number;
  pos: number;
  name: string | null;
  laps: number;
  metres: number;
};

export type WeeklyStandings = {
  rows: StandingsRow[];
  start: string;
  end: string;
  page: number;
  participants: number;
  updated: string | null;
  partial: boolean;
};

export type StandingsQuery = {
  rinkId: number;
  period: string;
  metric: string;
  page: number;
};
