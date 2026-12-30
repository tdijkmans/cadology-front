import { registerLocaleData } from '@angular/common';
import { HttpTestingController } from '@angular/common/http/testing';
import localeNl from '@angular/common/locales/nl';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../app.routes';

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
  const request = (number = 1) => {
    const req = http.expectOne((r) => r.url.endsWith('/standings'));
    expect(req.request.method).toBe('GET');
    expect(req.request.params.get('rinkId')).toBe('2822');
    expect(req.request.params.get('period')).toBe('week');
    expect(req.request.params.get('metric')).toBe('laps');
    expect(req.request.params.get('page')).toBe(String(number));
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
    expect(page().textContent).toContain('ophalen');
    request().flush(board);
    harness.detectChanges();
    expect(page().querySelectorAll('tbody tr')).toHaveLength(5);
    expect(page().textContent).toContain('Voorlopige stand');
    expect(page().textContent).toMatch(/28 dec.*30 dec/s);
    expect(page().textContent).toContain('❄️ IJs');
    expect(page().textContent).toContain('AB-1234-1');
    expect(
      page().querySelector('tbody tr:nth-child(2) td')?.textContent?.trim(),
    ).toBe('1');
    expect(page().querySelector('a')?.getAttribute('href')).toBe(
      '/weekklassement',
    );
  });

  it('loads the full ranking from the old URL and fetches the next page', async () => {
    await harness.navigateByUrl('/klassement');
    request().flush(board);
    harness.detectChanges();
    expect(page().querySelectorAll('tbody tr')).toHaveLength(6);
    page().querySelector<HTMLButtonElement>('nav button:last-child')!.click();
    request(2).flush({
      ...board,
      page: 2,
      rows: [{ ...rows[0], pos: 51, rank: 51, name: null }],
    });
    harness.detectChanges();
    expect(page().textContent).toContain('Pagina 2');
    expect(page().querySelector('tbody tr td')?.textContent?.trim()).toBe('51');
    expect(
      page().querySelector<HTMLButtonElement>('nav button:last-child')!
        .disabled,
    ).toBe(true);
  });

  it('distinguishes an API failure from an empty week and can retry', async () => {
    await harness.navigateByUrl('/weekklassement');
    request().flush({}, { status: 503, statusText: 'Unavailable' });
    harness.detectChanges();
    expect(page().querySelector('[role=alert]')).toBeTruthy();
    page().querySelector('button')!.click();
    request().flush({ ...board, participants: 0, rows: [], partial: false });
    harness.detectChanges();
    expect(page().textContent).toContain('geen resultaten');
    expect(page().querySelector('[role=alert]')).toBeNull();
  });
});
