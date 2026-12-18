import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { vi } from 'vitest';
import { routes } from '../../app.routes';
import { HomeComponent } from './home.component';

describe('Mijn IJstijden routes', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  const screen = () => harness.routeNativeElement!;
  const board = () => http.expectOne((r) => r.url.endsWith('/standings'));
  const weekly = {
    rows: [{ rank: 1, pos: 1, score: 42, name: 'Noord', mine: false }],
    updated: '2026-12-17T17:00:00Z',
    partial: true,
    pending: 3,
    participants: 1,
  };
  beforeEach(async () => {
    localStorage.clear();
    vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    TestBed.configureTestingModule({ providers: [provideRouter(routes)] });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });
  afterEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
    http.verify({ ignoreCancelled: true });
  });
  it('shows the public Haarlem week and never sends an empty chip', async () => {
    await harness.navigateByUrl('/', HomeComponent);
    const req = board();
    expect(req.request.body).toMatchObject({
      rinkId: 2822,
      period: 'week',
      metric: 'laps',
      members: [],
    });
    expect(req.request.body.mine).toBeUndefined();
    req.flush(weekly);
    harness.detectChanges();
    expect(screen().textContent).toContain('Noord');
    expect(screen().textContent).toContain('Voorlopige stand');
    expect(screen().querySelector('form')).toBeTruthy();
    await harness.navigateByUrl('/klassement', HomeComponent);
    board().flush(weekly);
    harness.detectChanges();
    expect(screen().textContent).toContain('Noord');
    expect(screen().textContent).not.toContain('Eigen groep');
    expect(screen().textContent).not.toContain('Je transponder');
  });
  it('keeps the form available when standings fail and can retry', async () => {
    await harness.navigateByUrl('/', HomeComponent);
    board().flush({}, { status: 500, statusText: 'Offline' });
    harness.detectChanges();
    expect(screen().querySelector('input[name=chip]')).toBeTruthy();
    screen().querySelector<HTMLButtonElement>('.preview button')!.click();
    harness.detectChanges();
    board().flush({ ...weekly, rows: [] });
    harness.detectChanges();
    expect(screen().textContent).toContain('nog geen resultaten');
  });
  it('selects by activity ID on entry and never presents the latest workout for an unknown ID', async () => {
    localStorage.setItem('chipCode', JSON.stringify('AB-12345'));
    const home = await harness.navigateByUrl('/trainingen/7', HomeComponent);
    for (const side of ['current', 'previous']) {
      http
        .expectOne((r) => r.url.endsWith('/' + side + '/AB-12345'))
        .flush({
          type: side + 'SeasonActivities',
          meta: { chipCode: 'AB-12345' },
          data:
            side === 'previous'
              ? []
              : [8, 7].map((id) => ({
                  activityId: id,
                  location: 'Baan ' + id,
                  startTime: '2026-12-0' + id,
                  trackLength: 400,
                  bestLap: {},
                  laps: [],
                  lapCount: 0,
                })),
        });
    }
    harness.detectChanges();
    board().flush(weekly);
    harness.detectChanges();
    expect(screen().querySelector('.hero h2')?.textContent).toContain('Baan 7');
    expect(screen().querySelectorAll('nav a')).toHaveLength(4);
    expect(screen().textContent).toContain('Techniek beoordelen');
    await harness.navigateByUrl('/trainingen/999', HomeComponent);
    expect(screen().textContent).toContain('Training niet gevonden');
    expect(screen().querySelector('.hero')).toBeNull();
    await harness.navigateByUrl('/trainingen', HomeComponent);
    home.filter.set('Baan 7');
    await harness.navigateByUrl('/trainingen/7', HomeComponent);
    board().flush(weekly);
    await harness.navigateByUrl('/trainingen', HomeComponent);
    expect(home.filtered().length).toBe(1);
    await harness.navigateByUrl('/', HomeComponent);
    board().flush(weekly);
    expect(home.a()?.activityId).toBe(8);
  });
});
