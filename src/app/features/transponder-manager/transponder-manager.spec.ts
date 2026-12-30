import { TestBed } from '@angular/core/testing';
import { TransponderManagerFeature } from './transponder-manager';

describe('TransponderManagerFeature', () => {
  beforeEach(() => localStorage.clear());

  it('adds and removes a transponder through the public form', () => {
    TestBed.configureTestingModule({
      imports: [TransponderManagerFeature],
    });
    const fixture = TestBed.createComponent(TransponderManagerFeature);
    fixture.detectChanges();

    const inputs = fixture.nativeElement.querySelectorAll('input');
    inputs[0].value = 'AB-123';
    inputs[0].dispatchEvent(new Event('input'));
    inputs[1].value = 'Race';
    inputs[1].dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const form = fixture.nativeElement.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit'));
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Race');
    expect(fixture.nativeElement.textContent).toContain('AB-123');
    expect(localStorage.getItem('chipCode')).toBe('AB-123');

    const remove = Array.from(fixture.nativeElement.querySelectorAll('button')).find(
      (button: unknown) => (button as HTMLButtonElement).textContent?.trim() === 'Loskoppelen',
    ) as HTMLButtonElement;
    remove.click();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Nog geen transponder gekoppeld');
  });
});
