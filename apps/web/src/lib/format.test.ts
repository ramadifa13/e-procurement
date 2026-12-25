import { describe, expect, it } from 'vitest';
import { formatDateTime } from './format';

describe('formatDateTime', () => {
  it('uses the required Indonesian date-time shape', () => {
    expect(formatDateTime('2026-12-25T14:05:09.000Z')).toMatch(
      /^\d{2} [A-Za-zÀ-ÿ]+ \d{4}, \d{2}:\d{2}:\d{2}$/
    );
  });
});
