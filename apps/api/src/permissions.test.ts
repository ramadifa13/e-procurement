import { describe, expect, it } from 'vitest';
import { Role } from '@eproc/database';
import { can, modules } from './permissions';

describe('module permissions', () => {
  it('defines access for each workflow module and all roles', () => {
    const roles = Object.values(Role);
    expect(roles).toHaveLength(11);
    expect(Object.keys(modules)).toHaveLength(10);
    for (const module of Object.keys(modules) as (keyof typeof modules)[]) {
      expect(can('SUPER_ADMIN', module, 'read')).toBe(true);
      expect(can('SUPER_ADMIN', module, 'write')).toBe(true);
      for (const role of roles) {
        expect(typeof can(role, module, 'read')).toBe('boolean');
        expect(typeof can(role, module, 'write')).toBe('boolean');
      }
    }
  });
  it('keeps vendors out of internal evaluations', () => {
    expect(can('VENDOR', 'evaluations', 'read')).toBe(false);
    expect(can('VENDOR', 'evaluations', 'write')).toBe(false);
  });
  it('permits warehouse staff to record receipts', () => {
    expect(can('WAREHOUSE', 'receipts', 'write')).toBe(true);
    expect(can('WAREHOUSE', 'invoices', 'write')).toBe(false);
  });
});
