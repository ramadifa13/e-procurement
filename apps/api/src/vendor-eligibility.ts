import { Prisma } from '@eproc/database';

export const currentVendorDocumentWhere = (now = new Date()): Prisma.DocumentWhereInput => ({
  purpose: { in: ['LEGAL', 'TAX', 'LICENSE'] },
  OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
});

export const eligibleVendorWhere = (categoryId: string, now = new Date()): Prisma.VendorWhereInput => ({
  status: 'APPROVED',
  active: true,
  blacklisted: false,
  categories: { some: { categoryId } },
  documents: { some: currentVendorDocumentWhere(now) },
});
