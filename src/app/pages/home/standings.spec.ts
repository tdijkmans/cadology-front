import { score, gap, riderName } from './standings';
describe('Klassement', () => {
  it('prefers the MYLAPS label and never displays old aliases', () => {
    expect(riderName('❄️Komeet🚀', 'Lokaal')).toBe('❄️Komeet🚀');
    expect(riderName(null, 'Lokaal')).toBe('Lokaal');
    expect(riderName('Rijder 1234ABCD')).toBe('Geen bordnaam');
    expect(riderName(null)).toBe('Geen bordnaam');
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
