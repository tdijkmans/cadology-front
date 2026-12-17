export type Measurements = {
  durations_ms: (number | null)[];
  offsets_ms: (number | null)[];
  numbers: (number | null)[];
  boundaries: number[];
  statuses: (string | null)[];
  source_count: number;
  training_ms: number | null;
  format_version: number;
};
export const calculationVersion = 1;
export function calculate(m: Measurements, length: number) {
  if (m.format_version !== 1) throw Error('Unsupported measurement format');
  const valid = m.durations_ms.filter((n): n is number => n !== null && n > 0);
  const total = valid.reduce((sum, n) => sum + n, 0);
  // Count completed laps according to the provider. Only measured laps contribute to timing.
  return {
    lap_count: m.source_count,
    distance_m: length * m.source_count,
    duration_ms: m.training_ms,
    fastest_ms: valid.length ? valid.reduce((a, b) => Math.min(a, b)) : null,
    average_ms: valid.length ? Math.round(total / valid.length) : null,
    active_ms: valid.length ? total : null,
  };
}
