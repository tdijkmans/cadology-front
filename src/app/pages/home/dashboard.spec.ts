import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { By } from '@angular/platform-browser';
import { Standings } from './standings';
import { vi } from 'vitest';
import { routes } from '../../app.routes';
import { HomeComponent } from './home.component';

describe('Mijn IJstijden routes', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  const screen = () => harness.routeNativeElement!;
  const board = () => http.expectOne((r) => r.url.endsWith('/standings'));
  const venues = () => {
    http
      .expectOne((r) => r.url.endsWith('/rinks'))
      .flush({
        rinks: [
          { id: 2822, city: 'Haarlem', track_length_m: 400 },
          { id: 999, city: 'Leiden', track_length_m: 250 },
        ],
      });
    harness.detectChanges();
  };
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
    venues();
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
  it('plots recent distances from oldest to newest across rink lengths', async () => {
    localStorage.setItem('chipCode', JSON.stringify('AA-11'));
    await harness.navigateByUrl('/', HomeComponent);
    for (const side of ['current', 'previous']) {
      http
        .expectOne((r) => r.url.endsWith('/' + side + '/AA-11'))
        .flush({
          type: side + 'SeasonActivities',
          meta: { chipCode: 'AA-11' },
          data:
            side === 'previous'
              ? []
              : [250, 400].map((trackLength, i) => ({
                  activityId: i + 1,
                  location: 'Baan',
                  trackLength,
                  lapCount: 4,
                  bestLap: {},
                  laps: [],
                  startTime: '2026-12-0' + (i + 1),
                })),
        });
    }
    harness.detectChanges();
    board().flush(weekly);
    harness.detectChanges();
    const bars = screen().querySelectorAll<HTMLElement>('.spark i');
    expect(Array.from(bars, (bar) => bar.style.height)).toEqual([
      '62.5%',
      '100%',
    ]);
    expect(bars[0].title).toContain('1,00 km');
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
    expect(screen().querySelector('.spark')).toBeNull();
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

  const standings = () =>
    harness.routeDebugElement!.query(By.directive(Standings))
      .componentInstance as Standings;
  it('loads the shared rink directly and persists the next choice', async () => {
    await harness.navigateByUrl(
      '/klassement?rinkId=999&period=day',
      HomeComponent,
    );
    http.expectNone((r) => r.url.endsWith('/standings'));
    venues();
    const req = board();
    expect(req.request.body.rinkId).toBe(999);
    expect(standings().publicParams().rinkId).toBe('999');
    expect(screen().textContent).toContain('Leiden · 250 m');
    screen()
      .querySelector<HTMLButtonElement>('[aria-label="IJsbaan"] button')!
      .click();
    harness.detectChanges();
    expect(req.cancelled).toBe(true);
    expect(board().request.body.rinkId).toBe(2822);
    expect(JSON.parse(localStorage.getItem('cad.boardPrefs')!).rinkId).toBe(
      '2822',
    );
  });
  it('restores Leiden on a regular visit and shows its scan boundary', async () => {
    localStorage.setItem(
      'cad.boardPrefs',
      JSON.stringify({ rinkId: '999', period: 'season' }),
    );
    await harness.navigateByUrl('/klassement', HomeComponent);
    venues();
    const req = board();
    expect(req.request.body.rinkId).toBe(999);
    req.flush({
      ...weekly,
      scanned: false,
      coveredFrom: '2026-10-01',
      start: '2026-07-01',
      end: '2026-12-19',
    });
    harness.detectChanges();
    expect(screen().textContent).toContain('Teruggezocht tot 1 okt');
    expect(
      screen().querySelector('[aria-label="Klassement Leiden"]'),
    ).toBeTruthy();
  });
  it('falls back explicitly when a shared rink no longer exists', async () => {
    await harness.navigateByUrl('/klassement?rinkId=123', HomeComponent);
    venues();
    expect(board().request.body.rinkId).toBe(2822);
    expect(screen().textContent).toContain('niet beschikbaar');
  });
  it('shares only public filters and prioritises them over local preferences', async () => {
    localStorage.setItem(
      'cad.boardPrefs',
      JSON.stringify({ metric: 'speed', period: 'season' }),
    );
    localStorage.setItem('chipCode', JSON.stringify('BB-55'));
    await harness.navigateByUrl(
      '/klassement?rinkId=2822&period=day&date=2025-01-02&metric=distance',
      HomeComponent,
    );
    venues();
    http
      .match((r) => r.url.includes('/BB-55'))
      .forEach((req) => req.flush({}, { status: 500, statusText: 'Offline' }));
    const req = board();
    expect(req.request.body).toMatchObject({
      metric: 'distance',
      period: 'day',
      date: '2025-01-02',
      mine: 'BB-55',
    });
    req.flush(weekly);
    const ui = standings();
    ui.show('top', 'Vrienden');
    ui.find('AA-11');
    harness.detectChanges();
    const search = board();
    expect(search.request.body).toMatchObject({
      members: ['BB-55'],
      search: 'AA-11',
    });
    search.flush({ ...weekly, found: 1 });
    await ui.share();
    expect(new URL(ui.shareUrl()).search).toBe(
      '?rinkId=2822&period=day&date=2025-01-02&metric=distance',
    );
    expect(ui.shareUrl()).not.toContain('BB-55');
    expect(ui.shareUrl()).not.toContain('AA-11');
  });
  it('keeps favorites separate and does not request everyone on an empty selection', async () => {
    await harness.navigateByUrl('/klassement', HomeComponent);
    venues();
    const key = 'a'.repeat(32);
    board().flush({
      ...weekly,
      found: 1,
      rows: [{ ...weekly.rows[0], bookmark: key }],
    });
    harness.detectChanges();
    screen().querySelector<HTMLButtonElement>('.star')!.click();
    harness.detectChanges();
    expect(localStorage.getItem('cad.chips')).toBeNull();
    const ui = standings();
    ui.show('favorites');
    harness.detectChanges();
    expect(board().request.body.favorites).toEqual([key]);
    ui.star(key, 'Noord');
    harness.detectChanges();
    expect(screen().textContent).toContain('Nog geen favorieten');
    http.expectNone((r) => r.url.endsWith('/standings'));
  });
  it('cancels stale requests and resets pages on changing selection', async () => {
    await harness.navigateByUrl('/klassement', HomeComponent);
    venues();
    const old = board();
    const ui = standings();
    ui.page.set(2);
    harness.detectChanges();
    expect(old.cancelled).toBe(true);
    const page = board();
    ui.find('sneeuw');
    harness.detectChanges();
    expect(page.cancelled).toBe(true);
    const req = board();
    expect(req.request.body).toMatchObject({ page: 1, search: 'sneeuw' });
    req.flush({ ...weekly, found: 0, rows: [] });
    harness.detectChanges();
    expect(screen().textContent).toContain('Geen resultaten');
  });
  it('shows the closest better score before distant targets and highlights a tie across pages', async () => {
    localStorage.setItem('chipCode', JSON.stringify('BB-55'));
    await harness.navigateByUrl('/klassement', HomeComponent);
    venues();
    http
      .match((r) => r.url.includes('/BB-55'))
      .forEach((req) => req.flush({}, { status: 500, statusText: 'Offline' }));
    board().flush(weekly);
    const ui = standings();
    ui.show('around');
    harness.detectChanges();
    const around = board();
    expect(around.request.body.around).toBe(true);
    const me = { rank: 50, pos: 51, name: 'Jip', mine: true, score: 42 };
    around.flush({
      ...weekly,
      participants: 72,
      found: 72,
      me,
      rows: [{ ...me, mine: false, pos: 50, name: 'Noor' }, me],
      targets: [
        { pos: 10, score: 150 },
        { pos: 49, name: 'Sam', score: 43 },
      ],
    });
    harness.detectChanges();
    expect(screen().querySelector('.stand-me span')?.textContent).toContain(
      'Sam',
    );
    expect(screen().querySelector('.stand-me span')?.textContent).toContain(
      '2 rondes extra',
    );
    expect(screen().querySelector('tr.chosen')?.textContent).toContain('Jip');
    expect(screen().querySelectorAll('tbody tr')).toHaveLength(2);
  });

  it('opens the winning laps and updates both screens after a manual pause', async () => {
    localStorage.setItem('chipCode', JSON.stringify('AB-12345'));
    const home = await harness.navigateByUrl('/progressie', HomeComponent);
    const start = Date.parse('2026-12-17T10:00:00Z');
    const ride = {
      activityId: 17,
      location: 'Haarlem',
      startTime: new Date(start).toISOString(),
      trackLength: 400,
      lapCount: 6,
      bestLap: { duration: 30 },
      totalTrainingMinutes: 3.1,
      laps: Array.from({ length: 6 }, (_, i) => ({
        lapNr: i + 1,
        duration: i ? 30 : 36,
        speed: 40,
        startTime: new Date(start + (i ? 6000 + i * 30000 : 0)).toISOString(),
      })),
    };
    for (const side of ['current', 'previous']) {
      http
        .expectOne((r) => r.url.endsWith('/' + side + '/AB-12345'))
        .flush({
          type: side + 'SeasonActivities',
          meta: { chipCode: 'AB-12345' },
          data: side === 'previous' ? [] : [ride],
        });
    }
    harness.detectChanges();
    const target = '.record button[aria-label^="5 × 400 m"]';
    const button = screen().querySelector<HTMLButtonElement>(target);
    expect(button?.textContent).toContain('2:30,000');
    button!.click();
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(home.s.selected()).toBe(17);
    expect(home.range()).toEqual([1, 5]);
    expect(home.session().some((e) => e.lapTarget && e.target === 5)).toBe(
      true,
    );
    home.label = 'Pauze';
    home.first = home.last = 3;
    home.saveBlock();
    harness.detectChanges();
    expect(home.session().some((e) => e.lapTarget && e.target === 5)).toBe(
      false,
    );
    expect(home.rolling().every((value) => value === null)).toBe(true);
    await harness.navigateByUrl('/progressie', HomeComponent);
    expect(screen().querySelector(target)).toBeNull();
    expect(screen().querySelector('.week-best')).toBeTruthy();
    expect(home.goalTotals().distance).toBe(2400);
  });
});
