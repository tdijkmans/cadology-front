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

import { initial, snapshot, sync, season } from './packages/default/Cadology-Serverless/haarlem.js';
const now = new Date('2026-12-15T12:00Z');
const ride = (id,chipCode, startTime='2026-12-14T23:10:00Z')=>({id,chipCode,startTime,endTime:startTime});
const mockPage = activities=>({location:{id:2822},activities,activityCount:activities.length});
test('Haarlem only, no on-demand Speedhive calls', async t=>{
  const request=t.mock.method(globalThis,'fetch',async()=>{throw Error()});
  assert.equal((await get('/standings/3930')).statusCode,404);
  assert.equal((await get('/standings/2822',{mine:'!'})).statusCode,400);
  assert.equal(request.mock.callCount(),0);
});
test('Haarlem aggregates sessions, updates changed rides and respects the local day',async()=>{
  const state=initial(now);
  const items=[ride(1,'AB-12345'),ride(2,'AB-12345','2026-12-14T22:00Z'),ride(3,'ZZ-99999'),ride(4,'OTHER','2026-05-01')];
  let calls=0;
  let laps=6;
  const get=async path=>{
    if(path.startsWith('/locations/2822/'))return mockPage(items);
    assert.match(path,/^\/training\/activities\/[123]\/sessions$/);
    calls++;
    return {stats:{lapCount:path.endsWith('/3/sessions')?12:laps}};
  };
  await sync(state,now,get,1);
  assert.equal(snapshot(state,now,'').partial,true);
  await sync(state,now,get);
  await sync(state,now,get);
  assert.equal(calls,3);
  const board=snapshot(state,now,'ab-12345');
  assert.equal(board.partial,false);
  assert.deepEqual(board.rows.map(r=>r.rank),[1,1]);
  assert.equal(board.rows.find(r=>r.mine).today,6);
  assert.doesNotMatch(JSON.stringify([board,state]),/AB-12345|ZZ-99999/);
  items[0].endTime='2026-12-15T10:00Z';
  laps=8;
  await sync(state,now,get);
  assert.equal(calls,4);
  assert.equal(snapshot(state,now,'').rows[0].laps,14);
  assert.equal(snapshot(state,new Date('2026-12-16'), '').rows[0].today,0);
});
test('Amsterdam season and two calendar years',async()=>{
  assert.equal(season('2026-06-30T22:00Z'),2026);
  const jan=new Date('2027-01-02');
  const state=initial(jan);
  const years=[];
  await sync(state,jan,async path=>{
    years.push(new URL(path,'https://example.org').searchParams.get('year'));
    return mockPage([]);
  });
  assert.deepEqual(years,['2027','2026']);
});
test('overlapping pages and rate limits',async()=>{
 const state=initial(now);
 const items=Array.from({length:105},(_,i)=>ride(i,'TEST'));
 const get=async path=>{
   if(!path.startsWith('/locations/'))return {stats:{lapCount:1}};
   const offset=Number(new URL(path,'https://example.org').searchParams.get('offset'));
   return {...mockPage(items),activities:items.slice(offset,offset+100)};
 };
 await sync(state,now,get);
 assert.equal(snapshot(state,now,'').partial,true);
 await sync(state,now,get);
 assert.equal(snapshot(state,now,'').rows[0].laps,105);
 assert.equal(snapshot(state,now,'').partial,false);
 await assert.rejects(sync(initial(now),now,async path=>{
   if(path.startsWith('/locations/'))return get(path);
   throw Object.assign(Error('rate limited'),{status:503});
 }),/rate limited/);
});

test('private storage roundtrip and read-only public endpoint', async t=>{
  const {storage}=await import('./packages/default/Cadology-Serverless/haarlem.js');
  const current=new Date('2026-12-15T12:00Z');
  t.mock.timers.enable({apis:['Date'],now:+current});
  const config=JSON.stringify({bucket:'cad-test',accessKeyId:'sample',secretAccessKey:'test'});
  const old=process.env.HAARLEM_STORAGE;
  t.after(()=>{if(old===undefined)delete process.env.HAARLEM_STORAGE;else process.env.HAARLEM_STORAGE=old;});
  delete process.env.HAARLEM_STORAGE;
  assert.equal((await get('/standings/2822')).statusCode,503);
  process.env.HAARLEM_STORAGE=config;
  let stored;
  t.mock.method(globalThis,'fetch',async req=>{
    assert.equal(req.url,'https://cad-test.ams3.digitaloceanspaces.com/haarlem/2026.json');
    assert.match(req.headers.get('authorization'),/^AWS4/);
    if(req.method==='PUT'){
      assert.equal(req.headers.get('x-amz-acl'),'private');
      stored=await req.text();
      return new Response('');
    }
    return new Response(stored,{status:stored?200:404});
  });
  const store=await storage(config,current);
  assert.equal(await store.read(),null);
  const state=initial(current);
  await sync(state,current,async path=>path.startsWith('/locations/')?mockPage([ride(1,'TEST')]):{stats:{lapCount:32}});
  await store.write(state);
  const response=await get('/standings/2822',{mine:'TEST'});
  assert.equal(response.statusCode,200);
  assert.equal(response.body.rows[0].mine,true);
  assert.equal(response.body.rows[0].laps,32);
  assert.doesNotMatch(JSON.stringify(response.body),/salt|TEST|entries/);
});
