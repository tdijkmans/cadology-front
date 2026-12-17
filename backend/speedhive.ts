import type { Measurements } from '../shared/measurements.ts';
export function milliseconds(input: unknown) {
  if (input == null || input === '') return null;
  const parts = String(input).replace(',', '.').split(':');
  if (parts.length > 3 || parts.some((p) => !/^\d+(\.\d+)?$/.test(p)))
    return null;
  return Math.round(parts.reduce((n, p) => n * 60 + Number(p), 0) * 1000);
}
export function measurements(result: any, start: Date): Measurements {
  const count = result?.stats?.lapCount;
  if (
    !Number.isSafeInteger(count) ||
    count < 0 ||
    !Array.isArray(result.sessions)
  )
    throw Error('Invalid statistics');
  const m: Measurements = {
    source_count: count,
    training_ms: milliseconds(result.stats.totalTrainingTime),
    durations_ms: [],
    offsets_ms: [],
    numbers: [],
    statuses: [],
    boundaries: [],
    format_version: 1,
  };
  for (const session of result.sessions) {
    m.boundaries.push(m.numbers.length);
    for (const lap of session.laps) {
      m.durations_ms.push(milliseconds(lap.duration));
      const offset = Date.parse(lap.dateTimeStart) - start.getTime();
      m.offsets_ms.push(Math.abs(offset) <= 2147483647 ? offset : null);
      m.numbers.push(Number.isInteger(lap.nr) ? lap.nr : null);
      m.statuses.push(lap.status == null ? null : String(lap.status));
    }
  }
  if (count > 0 && !m.numbers.length) throw Error('Incomplete measurements');
  return m;
}
export class UpstreamError extends Error {
  status: number;
  pause: number;
  constructor(status: number, after: string | null) {
    super('Speedhive HTTP ' + status);
    this.status = status;
    this.pause =
      after && /^\d+$/.test(after)
        ? Number(after)
        : Math.max(0, ((Date.parse(after ?? '') || 0) - Date.now()) / 1000);
  }
}
export async function fetchSource(path: string) {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    Origin: 'https://sporthive.com',
  };
  if (process.env.MYLAPS_API_KEY)
    headers['Apikey'] = process.env.MYLAPS_API_KEY;
  const response = await fetch(
    'https://practice-api.speedhive.com/api/v1' + path,
    { headers, signal: AbortSignal.timeout(10000), redirect: 'error' },
  );
  if (!response.ok)
    throw new UpstreamError(
      response.status,
      response.headers.get('retry-after'),
    );
  return response.json();
}
