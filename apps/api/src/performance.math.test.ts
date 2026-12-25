import { describe, expect, it } from 'vitest';
import { scorePerformance } from './performance.math';

describe('vendor performance scoring', () => {
  const policy = { quality: 30, timeliness: 25, price: 20, compliance: 15, service: 10, continueMin: 80, improveMin: 60 };
  it('scores all dimensions and applies configured thresholds', () => {
    expect(scorePerformance({ quality: 90, timeliness: 80, price: 85, compliance: 90, service: 80 }, policy)).toEqual({ total: 85.5, recommendation: 'CONTINUE' });
    expect(scorePerformance({ quality: 60, timeliness: 60, price: 60, compliance: 60, service: 60 }, policy).recommendation).toBe('IMPROVE');
  });
  it('rejects weights that do not total 100', () => {
    expect(() => scorePerformance({ quality: 80, timeliness: 80, price: 80, compliance: 80, service: 80 }, { ...policy, quality: 29 })).toThrow();
  });
});
