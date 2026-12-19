export const periods = {
  day: 'Dag',
  week: 'Week',
  month: 'Maand',
  season: 'Seizoen',
  custom: 'Eigen periode',
};
export type Period = keyof typeof periods;
const iso = (d: Date) => d.toISOString().slice(0, 10);
const day = 86400000;
export function isDate(value: string) {
  return (
    /^20\d\d-\d\d-\d\d$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    iso(new Date(value)) === value
  );
}
export function localDate(value: string) {
  return isDate(value)
    ? new Date(value).toLocaleDateString('nl-NL', {
        timeZone: 'UTC',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : '';
}
// Operate on local calendar dates as UTC days to avoid DST offsets.
export function shift(
  period: Period,
  date: string,
  until: string,
  direction: number,
  today: string,
) {
  if (
    !isDate(date) ||
    (period === 'custom' && (!isDate(until) || until < date))
  )
    return null;
  const start = new Date(date);
  let length = 1;
  switch (period) {
    case 'week':
      start.setUTCDate(
        start.getUTCDate() - ((start.getUTCDay() + 6) % 7) + direction * 7,
      );
      break;
    case 'month':
      start.setUTCMonth(start.getUTCMonth() + direction, 1);
      break;
    case 'season':
      start.setUTCFullYear(
        start.getUTCFullYear() - Number(start.getUTCMonth() < 6) + direction,
        6,
        1,
      );
      break;
    case 'custom':
      length = (Date.parse(until) - +start) / day + 1;
      // Shift custom intervals by their inclusive length.
      start.setUTCDate(start.getUTCDate() + direction * length);
      break;
    case 'day':
      start.setUTCDate(start.getUTCDate() + direction);
  }
  const end = iso(new Date(+start + (length - 1) * day));
  if (!isDate(iso(start)) || iso(start) > today || length > 366) return null;
  return { date: iso(start), until: end > today ? today : end };
}
