export type StandingsRow = {
  rank: number;
  pos: number;
  name: string | null;
  chipCode?: string;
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

export type Rink = {
  id: number;
  city: string;
  track_length_m: number;
};
export type Rider = {
  rank: number;
  pos: number;
  score: number;
  mine: boolean;
  member: number | null;
  chipCode?: string;
  bookmark?: string;
  duplicate?: boolean;
  name: string | null;
  laps: number;
  metres: number;
};
export type Point = {
  day: string;
  rank: number;
};
export type Board = {
  rows: Rider[];
  me: Rider | null;
  targets: Rider[];
  participants: number;
  found?: number;
  scanned?: boolean;
  coveredFrom?: string | null;
  updated: string | null;
  partial: boolean;
  start: string;
  end: string;
  processed: number;
  pending: number;
};
