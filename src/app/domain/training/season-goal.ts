import { valid } from './analysis';

/** Distance and remaining/extra are in metres; the goal is entered in kilometres. */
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
