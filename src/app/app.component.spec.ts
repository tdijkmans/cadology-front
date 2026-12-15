import { TestBed } from '@angular/core/testing';
import { AppComponent } from './app.component';

describe('AppComponent', () => {
  it('renders the navigation, overlays and routed page outlet', () => {
    TestBed.configureTestingModule({
      imports: [AppComponent],
    });
    const fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    for (const selector of [
      'cad-menu',
      'cad-drawer',
      'cad-modal',
      'router-outlet',
    ]) {
      expect(root.querySelector(selector), selector).not.toBeNull();
    }
  });
});
