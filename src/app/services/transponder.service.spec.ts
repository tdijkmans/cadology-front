import { TestBed } from '@angular/core/testing';
import { TransponderService } from './transponder.service';

describe('TransponderService', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('adds, names, switches and removes transponders without touching diary data', () => {
    const service = TestBed.inject(TransponderService);
    localStorage.setItem('cad.entry.AB-1234.42', 'bewaar deze dagboeknotitie');

    expect(service.add('AB-1234', 'Hondsrug')).toBeNull();
    expect(service.add('CD-5678', 'Midden')).toBeNull();
    expect(service.active()).toBe('AB-1234');

    service.rename('AB-1234', 'Mijn IJs');
    expect(service.transponders()).toEqual([
      { code: 'AB-1234', name: 'Mijn IJs' },
      { code: 'CD-5678', name: 'Midden' },
    ]);

    service.select('CD-5678');
    expect(service.active()).toBe('CD-5678');
    expect(localStorage.getItem('chipCode')).toBe('CD-5678');

    service.remove('CD-5678');
    expect(service.active()).toBe('AB-1234');
    expect(service.transponders().map((chip) => chip.code)).toEqual(['AB-1234']);
    expect(localStorage.getItem('cad.entry.AB-1234.42')).toBe('bewaar deze dagboeknotitie');
  });

  it('validates duplicate codes and restores the active selection after refresh', () => {
    const service = TestBed.inject(TransponderService);

    expect(service.add(' ', '')).toBe('Voer een geldige transpondercode in.');
    expect(service.add('ab 123', 'Eerste')).toBeNull();
    expect(service.add('AB123', 'Tweede')).toBe('Deze transponder staat al in het overzicht.');

    localStorage.setItem('chipCode', 'AB123');
    TestBed.resetTestingModule();
    const restored = TestBed.inject(TransponderService);
    expect(restored.active()).toBe('AB123');
  });

  it('supports the legacy chipCode-only browser data', () => {
    localStorage.setItem('chipCode', 'legacy-1');
    TestBed.resetTestingModule();

    const service = TestBed.inject(TransponderService);
    expect(service.transponders()).toEqual([{ code: 'LEGACY-1', name: 'LEGACY-1' }]);
    expect(service.active()).toBe('LEGACY-1');
  });
});
