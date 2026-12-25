import { Role } from '@eproc/database';

export const modules = {
  planning: { read: ['REQUESTER', 'PROCUREMENT_OFFICER', 'PROCUREMENT_MANAGER', 'FINANCE', 'MANAGEMENT', 'AUDITOR'], write: ['PROCUREMENT_OFFICER', 'PROCUREMENT_MANAGER'] },
  requisitions: { read: ['REQUESTER', 'PROCUREMENT_OFFICER', 'PROCUREMENT_MANAGER', 'TENDER_COMMITTEE', 'FINANCE', 'MANAGEMENT', 'AUDITOR'], write: ['REQUESTER'] },
  rfqs: { read: ['PROCUREMENT_OFFICER', 'PROCUREMENT_MANAGER', 'VENDOR', 'AUDITOR'], write: ['PROCUREMENT_OFFICER'] },
  tenders: { read: ['PROCUREMENT_OFFICER', 'PROCUREMENT_MANAGER', 'TENDER_COMMITTEE', 'VENDOR', 'MANAGEMENT', 'AUDITOR'], write: ['TENDER_COMMITTEE', 'PROCUREMENT_OFFICER'] },
  evaluations: { read: ['PROCUREMENT_OFFICER', 'PROCUREMENT_MANAGER', 'TENDER_COMMITTEE', 'MANAGEMENT', 'AUDITOR'], write: ['TENDER_COMMITTEE'] },
  orders: { read: ['PROCUREMENT_OFFICER', 'PROCUREMENT_MANAGER', 'FINANCE', 'WAREHOUSE', 'LEGAL', 'VENDOR', 'MANAGEMENT', 'AUDITOR'], write: ['PROCUREMENT_OFFICER'] },
  contracts: { read: ['PROCUREMENT_OFFICER', 'PROCUREMENT_MANAGER', 'LEGAL', 'VENDOR', 'MANAGEMENT', 'AUDITOR'], write: ['LEGAL'] },
  receipts: { read: ['WAREHOUSE', 'PROCUREMENT_OFFICER', 'FINANCE', 'AUDITOR'], write: ['WAREHOUSE'] },
  invoices: { read: ['FINANCE', 'PROCUREMENT_OFFICER', 'PROCUREMENT_MANAGER', 'VENDOR', 'MANAGEMENT', 'AUDITOR'], write: ['VENDOR', 'FINANCE'] },
  performance: { read: ['PROCUREMENT_OFFICER', 'PROCUREMENT_MANAGER', 'MANAGEMENT', 'AUDITOR'], write: ['PROCUREMENT_OFFICER'] },
} as const;

export type ModuleName = keyof typeof modules;
export const can = (role: Role, module: ModuleName, action: 'read' | 'write') => role === 'SUPER_ADMIN' || (modules[module][action] as readonly string[]).includes(role);
