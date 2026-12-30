import { registerLocaleData } from '@angular/common';
import { HttpTestingController } from '@angular/common/http/testing';
import localeNl from '@angular/common/locales/nl';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { TuiTablePagination } from '@taiga-ui/addon-table';
import { routes } from '../../app.routes';
import { WeeklyStandingsFeature } from './weekly-standings';

registerLocaleData(localeNl);

describe('public Haarlem standings', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;

  const rows = Array.from({ length: 6 }, (_, index) => ({
    pos: index + 1,
    rank: index === 1 ? 1 : index + 1,
    name: index === 0 ? '❄️ IJs' : 'AB-1234-' + index,
    laps: index < 2 ? 80 : 80 - index,
    metres: 32000,
  }));
  const board = {
    start: '2026-12-28',
    end: '2026-12-30',
    updated: null,
    partial: true,
    page: 1,
    participants: 51,
    rows,
  };
  const page = () => harness.routeNativeElement!;
  const detect = async () => {
    await harness.fixture.whenStable();
    harness.detectChanges();
    await harness.fixture.whenStable();
  };
  const request = (number = 1) => {
    const req = http.expectOne((r) => r.url.includes('/standings'));
    expect(req.request.method).toBe('GET');
    expect(req.request.urlWithParams).toContain('rinkId=2822');
    expect(req.request.urlWithParams).toContain('period=week');
    expect(req.request.urlWithParams).toContain('metric=laps');
    expect(req.request.urlWithParams).toContain(`page=${number}`);
    return req;
  };
  beforeEach(async () => {
    TestBed.configureTestingModule({ providers: [provideRouter(routes)] });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });
  afterEach(() => http.verify());

  it('shows the public top five on the homepage with official ranks and board names', async () => {
    await harness.navigateByUrl('/');
    expect(page().textContent).toContain('Weekklassement Haarlem');
    request().flush(board);
    await detect();
    expect(page().querySelectorAll('tbody tr')).toHaveLength(5);
    expect(page().textContent).toContain('Voorlopige stand');
    expect(page().textContent).toMatch(/28 dec.*30 dec/s);
    expect(page().textContent).toContain('❄️ IJs');
    expect(page().textContent).toContain('AB-1234-1');
    expect(page().querySelector('tbody tr:nth-child(2) td')?.textContent?.trim()).toBe('1');
    expect(page().querySelector('a')?.getAttribute('href')).toBe('/weekklassement');
  });

  it('loads the full ranking from the old URL and fetches the next page', async () => {
    await harness.navigateByUrl('/klassement');
    request().flush(board);
    await detect();
    expect(page().querySelectorAll('tbody tr')).toHaveLength(6);
    const pagination = harness.routeDebugElement?.query(By.directive(TuiTablePagination));
    expect(pagination).toBeTruthy();
    const feature = harness.routeDebugElement?.query(By.directive(WeeklyStandingsFeature))?.componentInstance;
    (feature as any).onPagination({ page: 1, size: 50 });
    harness.detectChanges();
    request(2).flush({
      ...board,
      page: 2,
      rows: [{ ...rows[0], pos: 51, rank: 51, name: null }],
    });
    await detect();
    expect(page().querySelector('tbody tr td')?.textContent?.trim()).toBe('51');
  });

  it('distinguishes an API failure from an empty week and can retry', async () => {
    await harness.navigateByUrl('/weekklassement');
    request().flush({}, { status: 503, statusText: 'Unavailable' });
    await detect();
    expect(page().querySelector('[role=alert]')).toBeTruthy();
    const feature = harness.routeDebugElement?.query(By.directive(WeeklyStandingsFeature))?.componentInstance;
    (feature as any).retry();
    harness.detectChanges();
    request().flush({ ...board, participants: 0, rows: [], partial: false });
    await detect();
    expect(page().textContent).toContain('geen resultaten');
    expect(page().querySelector('[role=alert]')).toBeNull();
  });
});
