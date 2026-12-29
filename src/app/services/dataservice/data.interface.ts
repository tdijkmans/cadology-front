import type { Activity, Season } from '../../domain/training/activity';
export type { Activity, Lap, Season } from '../../domain/training/activity';

interface SeasonsResponse {
  data: Activity[];
  meta: { total: number; chipCode: string };
  type: Season;
}

interface Data {
  currentActivity: Activity;
  activities: Activity[];
}

interface CurrentData {
  currentActivity: Activity;
  curActivities: Activity[];
  prevActivities: Activity[];
}

type Status = 'loading' | 'loaded' | 'error';

export type { CurrentData, Data, SeasonsResponse, Status };
