import { TestBed } from '@angular/core/testing';

import { StatisticsService } from './statistics.service';

describe('StatisticsService', () => {
  let service: StatisticsService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(StatisticsService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('keeps histogram points at zero while a season has no laps', () => {
    const bins = service.getBinnedData([]);
    expect(bins).toHaveLength(36);
    expect(bins.every(bin => bin.normalizedCount === 0)).toBe(true);
  });
});
