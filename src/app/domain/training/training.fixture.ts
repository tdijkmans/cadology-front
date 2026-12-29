import type { Activity } from './activity';

export function ride(
  id: number,
  times: number[],
  start = '2026-07-06T09:00:00Z',
  trackLength = 400,
  location = 'Haarlem',
) {
  let time = Date.parse(start);
  return {
    activityId: id,
    startTime: new Date(time),
    trackLength,
    location,
    lapCount: times.length,
    laps: times.map((duration, i) => {
      const startTime = new Date(time).toISOString();
      time += duration * 1000;
      return { duration, startTime, lapNr: i + 1, speed: 0 };
    }),
  } as Activity;
}
