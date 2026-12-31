import { TestBed } from '@angular/core/testing';

import { trainingBlocks } from '../../domain/training/progress';
import { ride } from '../../domain/training/training.fixture';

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
    expect(fixture.nativeElement.querySelector('.enlarged input[type=range]')).toBeTruthy();
    chart.mode.set('Snelheid');
    expect(chart.plot()?.unit).toBe('km/u');
    expect(chart.plot()?.smooth[5]).toBeGreaterThan(48);
  });
});
