import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AngleGaugeComponent } from './angle-gauge.component';

describe('AngleGaugeComponent', () => {
  let component: AngleGaugeComponent;
  let fixture: ComponentFixture<AngleGaugeComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AngleGaugeComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(AngleGaugeComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('data', {
      name: 'Angle',
      value: 120,
      color: '#ff4500',
    });
    fixture.componentRef.setInput('title', 'Angle');
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
