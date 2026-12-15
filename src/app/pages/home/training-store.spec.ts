import { TestBed } from '@angular/core/testing';
import { HttpTestingController } from '@angular/common/http/testing';
import { TrainingStore } from './training-store';

describe('Transponder selection', () => {
  let store: TrainingStore, http: HttpTestingController;
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
    http = TestBed.inject(HttpTestingController);
    store = TestBed.inject(TrainingStore);
  });
  afterEach(() => {
    TestBed.resetTestingModule();
    http.verify();
    localStorage.clear();
  });
  function respond(code: string, side = 'current', summary = false) {
    const url = '/' + side + '/' + code + (summary ? '?summary=1' : '');
    http
      .expectOne((r) => r.url.endsWith(url))
      .flush({
        type: side + 'SeasonActivities',
        meta: { chipCode: code },
        data:
          side === 'previous'
            ? []
            : [
                {
                  activityId: 1,
                  location: code,
                  startTime: '2026-10-10',
                  trackLength: 250,
                  bestLap: {},
                  laps: [],
                },
              ],
      });
  }
  it('avoids invalid calls, cancels stale requests and keeps empty seasons separate', () => {
    expect(store.add('A/B', '')).toBe(false);
    store.add('a', 'First');
    const stale = http.match(() => true);
    store.add('b', 'Second');
    expect(stale.length).toBe(2);
    expect(stale.every((r) => r.cancelled)).toBe(true);
    respond('B', 'previous');
    expect(store.busy()).toBe(true);
    respond('B');
    expect(store.activity().location).toBe('B');
    expect(store.previous().rows).toEqual([]);
  });
  it('keeps sessions, notes, ratings and block edits scoped to the selected chip', () => {
    store.add('a', 'A');
    respond('A');
    respond('A', 'previous');
    store.update({
      note: 'Training A',
      ratings: { 1: 5 },
      blocks: [{ start: 0, end: 1, label: 'Pauze' }],
    });
    store.add('b', 'B');
    respond('B');
    respond('B', 'previous');
    expect(store.journal().note).toBe('');
    expect(store.journal().ratings).toEqual({});
    expect(store.journal().blocks).toBeUndefined();
    store.remove('B');
    expect(store.code()).toBe('A');
    expect(store.activity().location).toBe('A');
    expect(store.journal().note).toBe('Training A');
    expect(store.journal().ratings[1]).toBe(5);
    expect(store.journal().blocks?.[0].label).toBe('Pauze');
    store.remove('A');
    expect(store.rows()).toEqual([]);
  });
  it('keeps a successful season visible when the other one fails', () => {
    store.add('a', '');
    respond('A');
    http
      .expectOne((r) => r.url.endsWith('/previous/A'))
      .flush({}, { status: 503, statusText: 'Busy' });
    expect(store.activity().location).toBe('A');
    expect(store.previous().message).toContain('mislukt');
    expect(store.busy()).toBe(false);
  });
  it('requests a summary if the function reports the response size limit', () => {
    store.add('a', '');
    respond('A', 'previous');
    http
      .expectOne((r) => r.url.endsWith('/current/A'))
      .flush(
        { message: 'Try ?summary=1' },
        { status: 502, statusText: 'Limit' },
      );
    respond('A', 'current', true);
    expect(store.current().message).toContain('totalen');
  });
});
