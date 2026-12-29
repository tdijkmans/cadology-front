export interface Lap {
  lapNr: number;
  duration: number; // seconds
  speed: number; // km/h
  startTime: string;
}

export type Season = 'previousSeasonActivities' | 'currentSeasonActivities';
export interface Activity {
  activityId: number;
  location: string;
  startTime: Date;
  endTime: Date;
  trackLength: number; // metres
  bestLap: Lap;
  lapCount: number;
  totalTrainingTime: string;
  totalTrainingMinutes: number;
  averageSpeed: number;
  averageTime: number;
  medianTime: number;
  laps: Lap[];
  season: Season;
}
