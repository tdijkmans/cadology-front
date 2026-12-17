import { score, gap, riderName } from './standings';
describe('Klassement', () => {
  it('keeps the chosen MYLAPS label even when it resembles a code or alias', () => {
    expect(riderName('❄️Komeet🚀', 'AA-12345')).toBe('❄️Komeet🚀');
    expect(riderName(null, 'AA-12345')).toBe('AA-12345');
    expect(riderName('Rijder 1234ABCD')).toBe('Rijder 1234ABCD');
    expect(riderName('  Ice  Ice!  ')).toBe('Ice  Ice!');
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
