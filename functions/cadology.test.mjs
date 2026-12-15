import assert from 'node:assert/strict';
import test from 'node:test';
import { main } from './packages/default/Cadology-Serverless/index.js';

const get = (path, params = {}) => main({ http: { method: 'GET', path }, ...params });

function mockSeason(t, now = '2026-12-14', laps = 1) {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse(now) });
  t.mock.method(globalThis, 'fetch', async url => {
    const { hostname, pathname, searchParams } = new URL(url);
    assert.equal(hostname, 'practice-api.speedhive.com');
    if (pathname.endsWith('/sessions')) {
      return Response.json({
        id: Number(pathname.split('/').at(-2)),
        sessions: [{ laps: Array(laps).fill({ nr: 1, duration: '1:04.500', speed: { kph: 33.333 } }) }],
        stats: { lapCount: laps, totalTrainingTime: '1:59:59.600' },
        bestLap: { speed: { kph: 35.8 }, duration: '45.001', lapNr: 1 }
      });
    }
    assert.equal(pathname, '/api/v1/chips/code/ABC/training/activities');
    const year = Number(searchParams.get('year'));
    const offset = Number(searchParams.get('offset'));
    // One result per page, immediately before and at midnight in Amsterdam.
    const time = ['06-30T21:59:59Z', '06-30T22:00:00Z'][offset];
    return Response.json({
      activities: [{ id: year * 10 + offset, startTime: year + '-' + time }],
      activityCount: 2
    });
  });
}

test('health check leaves CORS to DigitalOcean', async () => {
  const result = await get('/');
  assert.equal(result.statusCode, 200);
  assert.equal(result.body.service, 'Cadology');
  assert.deepEqual(result.body.routes, ['/skater/:chipCode', '/current/:chipCode', '/previous/:chipCode', '/standings/:rinkId']);
  assert.ok(!Object.keys(result.headers).some(key => /^access-control-/i.test(key)));
});

test('rejects invalid input without contacting Speedhive', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', () => { throw Error('Unexpected request'); });
  assert.equal((await get('/current/..')).statusCode, 400);
  assert.equal((await get('/unknown/ABC')).statusCode, 404);
  assert.equal((await main({ http: { method: 'POST' } })).statusCode, 405);
  assert.equal(fetch.mock.callCount(), 0);
});

test('latest activity and season statistics include all pages', async t => {
  mockSeason(t);
  assert.equal((await get('/skater/ABC')).body.id, 20261);
  const { data, meta, type } = (await get('/current/ABC')).body;
  assert.equal(type, 'currentSeasonActivities');
  assert.equal(meta.total, 1);
  assert.equal(meta.fastestLap.activityId, 20261);
  assert.equal(meta.mostLaps.lapCount, 1);
  assert.equal(data[0].laps[0].duration, 64.5);
  assert.equal(data[0].totalTrainingTime, '2:00:00');
  const previous = await get('/previous/ABC');
  assert.deepEqual(previous.body.data.map(a => a.activityId), [20260, 20251]);
});

test('before July the current season starts in the previous year', async t => {
  mockSeason(t, '2026-06-30T21:59:59Z');
  const result = await main({ action: 'current', chipCode: 'ABC' });
  assert.deepEqual(result.body.data.map(a => a.activityId), [20260, 20251]);
});

test('empty season and missing latest activity', async t => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ activities: [] }));
  assert.equal((await get('/skater/ABC')).statusCode, 404);
  assert.equal((await get('/current/ABC')).body.meta.total, 0);
});

test('large responses can be requested without laps', async t => {
  mockSeason(t, '2026-12-14', 26000);
  assert.equal((await get('/current/ABC')).statusCode, 502);
  const result = await get('/current/ABC', { summary: '1' });
  assert.equal(result.body.data[0].lapCount, 26000);
  assert.deepEqual(result.body.data[0].laps, []);
});

test('standings share a rink cache and keep personal chip matches separate', async t => {
  const request = t.mock.method(globalThis, 'fetch', async url => {
    assert.equal(url, 'https://www.vinksite.com/LapsSubs/MRlaps.php?tid=3930&num=900&tfl=1&acc=0');
    return new Response('<b>Total=3;80<br>1;XX-12345;50;Piet;3<br>2;YY-22222;27;;<br>tttfff10:41');
  });
  const a = await get('/standings/3930', { mine: 'xx-12345' });
  const b = await get('/standings/3930', { mine: 'YY-22222' });
  assert.equal(a.statusCode, 200);
  assert.equal(a.body.total, 3);
  assert.equal(a.body.time, '10:41');
  assert.deepEqual(a.body.rows.map(r => r.mine), [true, false]);
  assert.deepEqual(b.body.rows.map(r => r.mine), [false, true]);
  assert.equal(b.body.rows[1].today, 0);
  assert.doesNotMatch(JSON.stringify(a.body), /XX-12345|YY-22222/);
  assert.equal(request.mock.callCount(), 1);
});

test('rejects unknown rinks and does not cache broken responses', async t => {
  const request = t.mock.method(globalThis, 'fetch', async () => new Response('stop'));
  assert.equal((await get('/standings/999999')).statusCode, 404);
  assert.equal((await get('/standings/456', { mine: '!' })).statusCode, 400);
  for (let i = 0; i < 2; i++) assert.equal((await get('/standings/456')).statusCode, 502);
  assert.equal(request.mock.callCount(), 2);
});
