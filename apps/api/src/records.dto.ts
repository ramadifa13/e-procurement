import { z } from 'zod';

export const recordInput = z.object({
  title: z.string().trim().min(3).max(200),
  description: z.string().max(10000).optional(),
  divisionId: z.string().uuid().optional(),
  categoryId: z.string().uuid().optional(),
  budgetId: z.string().uuid().optional(),
  vendorId: z.string().uuid().optional(),
  vendorIds: z.array(z.string().uuid()).max(100).optional(),
  parentId: z.string().uuid().optional(),
  amount: z.coerce.number().nonnegative().optional(),
  priority: z.enum(['LOW', 'NORMAL', 'HIGH', 'URGENT']).optional(),
  startsAt: z.coerce.date().optional(),
  dueAt: z.coerce.date().optional(),
  data: z.record(z.unknown()).default({}),
  lines: z.array(z.object({ catalogItemId: z.string().uuid().optional(), description: z.string().min(1), unit: z.string().min(1), quantity: z.coerce.number().positive(), unitPrice: z.coerce.number().nonnegative(), taxRate: z.coerce.number().min(0).max(100).default(0), discount: z.coerce.number().nonnegative().default(0) })).default([]),
});
export type RecordInput = z.infer<typeof recordInput>;
