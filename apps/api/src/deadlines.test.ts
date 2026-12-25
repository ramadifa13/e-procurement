import { describe, expect, it } from 'vitest';
import { deadlineBand } from './deadlines';

describe('deadline alerts', () => {
  const now = new Date('2026-12-25T00:00:00Z');
  it('uses increasingly urgent bands and one overdue band', () => {
    expect(deadlineBand(new Date('2027-02-01T00:00:00Z'), now)).toBeNull();
    expect(deadlineBand(new Date('2027-01-20T00:00:00Z'), now)).toBe('30');
    expect(deadlineBand(new Date('2026-12-30T00:00:00Z'), now)).toBe('7');
    expect(deadlineBand(new Date('2026-12-26T00:00:00Z'), now)).toBe('1');
    expect(deadlineBand(new Date('2026-12-24T00:00:00Z'), now)).toBe('overdue');
  });
});
