import { ranking, goals } from './standings';

const riders = [1, 2, 3, 4].map((rank, i) => ({
  rank,
  name: 'Rijder ' + rank,
  mine: rank === 2,
  laps: 100 - rank,
  today: [0, 5, 8, 8][i],
}));
describe('Klassement', () => {
  it('keeps the original season order and shares daily places', () => {
    const daily = ranking(riders, true);
    expect(daily.map((r) => r.rank)).toEqual([1, 1, 3]);
    expect(daily.map((r) => r.score)).toEqual([8, 8, 5]);
    expect(ranking(riders, false).map((r) => r.score)).toEqual([
      99, 98, 97, 96,
    ]);
    expect(goals(daily)).toEqual(['4 rondes om Rijder 4 voorbij te gaan']);
  });
  it('omits targets for a missing chip or the leader', () => {
    expect(goals(ranking(riders.slice(2), false))).toEqual([]);
    expect(goals(ranking(riders.slice(1), false))).toEqual([]);
  });
  it('requires overtaking the top ten cutoff', () => {
    const rows = Array.from({ length: 12 }, (_, i) => ({
      ...riders[0],
      rank: i + 1,
      laps: 30 - i,
      mine: i === 11,
    }));
    expect(goals(ranking(rows, false))).toContain(
      '3 rondes voor een plek in de top 10',
    );
  });
});
