import { score, gap } from './standings';
describe('Klassement', () => {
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
