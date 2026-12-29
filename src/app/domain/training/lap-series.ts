import type { Activity } from './activity';
import { type Block, speed, valid } from './analysis';
import { activeLaps, windows } from './progress';

/** Values, active mean and five-lap averages use the requested unit. */
export function lapSeries(
  activity: Activity,
  blocks: Block[],
  unit: 's' | 'km/u',
) {
  const values = activity.laps.map((l) =>
    unit === 's' ? l.duration : speed(l, activity.trackLength),
  );
  const active = activeLaps(activity, blocks);
  const included = values.filter(
    (v, i) => valid(v) && valid(active[i].duration),
  );
  const mean = included.reduce((sum, n) => sum + n, 0) / included.length;
  const fastest = active.reduce(
    (best, l, i) =>
      valid(l.duration) && (best === -1 || l.duration < active[best].duration)
        ? i
        : best,
    -1,
  );
  const smooth = windows(active, 5).map((total, i) => {
    if (total === null) return null;
    if (unit === 's') return total / 5;
    const window = values.slice(i - 4, i + 1);
    return window.every(valid) ? window.reduce((s, n) => s + n, 0) / 5 : null;
  });
  return { values, mean, fastest, smooth, count: included.length };
}
