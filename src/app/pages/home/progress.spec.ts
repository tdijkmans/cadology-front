import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { trainingBlocks } from '../../domain/training/progress';
import { ride } from '../../domain/training/training.fixture';
import { SeasonGoal } from './season-goal';
import { LapChart } from './lap-chart';

describe('Lap chart', () => {
  it('renders the chart with an active average, fastest lap and moving average after a rest', () => {
    const a = ride(3, [100, 30, 30, 30, 30, 29]);
    const fixture = TestBed.createComponent(LapChart);
    for (const [name, value] of Object.entries({
      activity: a,
      blocks: trainingBlocks(a),
      cursor: 5,
      range: [0, 0],
    }))
      fixture.componentRef.setInput(name, value);
    fixture.detectChanges();
    const chart = fixture.componentInstance;
    expect(chart.plot()).toMatchObject({ mean: 29.8, count: 5, fastest: 5 });
    expect(chart.plot()?.smooth).toEqual([null, null, null, null, null, 29.8]);
    chart.rolling.set(true);
    chart.large.set(true);
    fixture.detectChanges();
    expect(
      fixture.nativeElement.querySelector('.enlarged input[type=range]'),
    ).toBeTruthy();
    chart.mode.set('Snelheid');
    expect(chart.plot()?.unit).toBe('km/u');
    expect(chart.plot()?.smooth[5]).toBeGreaterThan(48);
  });
});
describe('Season goals', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });
  function mount() {
    const f = TestBed.createComponent(SeasonGoal);
    for (const [key, value] of Object.entries({
      code: 'A',
      year: 2026,
      distance: 100000,
    }))
      f.componentRef.setInput(key, value);
    f.detectChanges();
    return f;
  }
  it('edits, isolates and removes the local goal by season and transponder', () => {
    const f = mount(),
      c = f.componentInstance;
    c.write(50);
    c.write(100);
    f.detectChanges();
    expect(f.nativeElement.textContent).toContain('Doel gehaald');
    f.componentRef.setInput('code', 'B');
    f.detectChanges();
    expect(c.goal()).toBe(0);
    c.write(200);
    f.componentRef.setInput('year', 2027);
    f.detectChanges();
    expect(c.goal()).toBe(0);
    f.componentRef.setInput('code', 'A');
    f.componentRef.setInput('year', 2026);
    f.detectChanges();
    expect(c.goal()).toBe(100);
    c.write(0);
    expect(localStorage.getItem('cad.goal.A.2026')).toBeNull();
    expect(localStorage.getItem('cad.goal.B.2026')).toBe('200');
  });
  it('reports refused writes and keeps the previous value', () => {
    const c = mount().componentInstance;
    c.write(100);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw Error('disabled');
    });
    c.write(250);
    expect(c.error()).toContain('niet opgeslagen');
    expect(c.goal()).toBe(100);
  });
  it('can render when storage is inaccessible', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw Error('disabled');
    });
    const f = mount();
    expect(f.nativeElement.textContent).toContain('geblokkeerd');
  });
});
