import { score, gap, riderName } from './standings';
describe('Klassement', () => {
  it('keeps the chosen MYLAPS label even when it resembles a code or alias', () => {
    expect(riderName('❄️Komeet🚀', 'AA-12345')).toBe('❄️Komeet🚀');
    expect(riderName(null, 'AA-12345')).toBe('AA-12345');
    expect(riderName('Rijder 1234ABCD')).toBe('Rijder 1234ABCD');
    expect(riderName('  Ice  Ice!  ')).toBe('  Ice  Ice!  ');
    expect(riderName('  ', 'AA-12345')).toBe('AA-12345');
    expect(riderName('AA-12345')).toBe('AA-12345');
    expect(riderName(null)).toBe('—');
  });
  it('formats measured units', () => {
    expect(score('distance', 15200)).toBe('15,20 km');
    expect(score('fastest', 34512)).toBe('34,512');
    expect(score('speed', 44.3)).toBe('44,30 km/u');
  });
  it('requires overtaking a tied performance', () => {
    expect(gap('laps', 12, 12)).toBe('1 ronde extra');
    expect(gap('fastest', 34999, 34500)).toBe('0,500 s sneller');
  });
});

import { shift, isDate } from './standings-period';
describe('Haarlem periods', () => {
  const today = '2026-12-19';
  it('shifts across DST, month ends and the July season boundary', () => {
    expect(shift('week', '2026-03-29', '', 1, today)?.date).toBe('2026-03-30');
    expect(shift('month', '2026-03-31', '', -1, today)?.date).toBe(
      '2026-02-01',
    );
    expect(shift('season', '2026-06-30', '', 1, today)?.date).toBe(
      '2026-07-01',
    );
    expect(shift('day', today, '', 1, today)).toBeNull();
    expect(isDate('2026-02-29')).toBe(false);
  });
  it('keeps inclusive custom ranges within today and at most 366 days', () => {
    expect(shift('custom', '2026-12-12', '2026-12-16', 1, today)).toEqual({
      date: '2026-12-17',
      until: today,
    });
    expect(shift('custom', '2024-01-01', '2025-01-01', -1, today)).toBeNull();
  });
});
