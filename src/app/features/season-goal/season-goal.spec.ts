import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { SeasonGoal } from './season-goal';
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
