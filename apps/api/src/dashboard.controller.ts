import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Prisma, prisma, UserProfile } from '@eproc/database';
import { AuthGuard, AuthRequest } from './auth.guard';
import { can, ModuleName, modules } from './permissions';

function dashboardScope(profile: UserProfile): Prisma.ProcurementRecordWhereInput {
  const readable = Object.keys(modules).filter(name => can(profile.role, name as ModuleName, 'read'));
  const allowed: Prisma.ProcurementRecordWhereInput = { type: { in: readable } };
  if (profile.role === 'REQUESTER') return { AND: [allowed, { ownerId: profile.id }] };
  if (profile.role === 'VENDOR') {
    const vendorId = profile.vendorId ?? '00000000-0000-0000-0000-000000000000';
    return { AND: [allowed, { OR: [
      { type: { in: ['orders', 'contracts'] }, vendorId, status: { in: ['ACTIVE', 'COMPLETED'] } },
      { type: { in: ['rfqs', 'tenders'] }, vendorId, status: 'AWARDED' },
      { type: { in: ['rfqs', 'tenders'] }, status: { in: ['PUBLISHED', 'OPEN', 'CLOSED', 'AWARDED'] }, invitations: { some: { vendorId } } },
      { type: 'tenders', status: { in: ['PUBLISHED', 'OPEN', 'CLOSED', 'AWARDED'] }, data: { path: ['mode'], equals: 'OPEN' } },
    ] }] };
  }
  return allowed;
}

@ApiTags('dashboard')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller('dashboard')
export class DashboardController {
  @Get('summary')
  async summary(@Req() request: AuthRequest) {
    const profile = request.profile; const scope = dashboardScope(profile); const now = new Date(); const soon = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000); const start = new Date(now.getFullYear(), now.getMonth() - 11, 1); const yearStart = new Date(now.getFullYear() - 2, 0, 1);
    const readable = Object.keys(modules).filter(name => can(profile.role, name as ModuleName, 'read'));
    const [groups, budgets, pendingApprovalRows, expiringContracts, activeTenders, vendors, recent, timelineRows, yearlyRows] = await Promise.all([
      prisma.procurementRecord.groupBy({ by: ['type', 'status'], where: scope, orderBy: [{ type: 'asc' }, { status: 'asc' }], _count: { id: true }, _sum: { amount: true } }),
      ['VENDOR', 'WAREHOUSE', 'LEGAL', 'TENDER_COMMITTEE'].includes(profile.role) || (profile.role === 'REQUESTER' && !profile.divisionId) ? Promise.resolve([]) : prisma.budget.findMany({ where: profile.role === 'REQUESTER' ? { divisionId: profile.divisionId!, year: now.getFullYear() } : { year: now.getFullYear() } }),
      prisma.$queryRaw<{ count: number }[]>`SELECT COUNT(*)::int AS count FROM "Approval" a JOIN "ProcurementRecord" r ON r.id = a."recordId" WHERE a.status = 'IN_REVIEW' AND r.status = 'IN_REVIEW' AND r.type IN (${Prisma.join(readable)}) AND ${profile.role === 'SUPER_ADMIN' ? Prisma.sql`TRUE` : Prisma.sql`(a."delegatedToId" = ${profile.id}::uuid OR (a."delegatedToId" IS NULL AND a.role::text = ${profile.role}))`} AND NOT EXISTS (SELECT 1 FROM "Approval" earlier WHERE earlier."recordId" = a."recordId" AND earlier.status = 'IN_REVIEW' AND (earlier.step < a.step OR (earlier.step = a.step AND earlier.id < a.id)))`,
      prisma.procurementRecord.count({ where: { AND: [scope, { type: 'contracts', status: 'ACTIVE', dueAt: { gte: now, lte: soon } }] } }),
      prisma.procurementRecord.count({ where: { AND: [scope, { type: 'tenders', status: { in: ['PUBLISHED', 'OPEN'] } }] } }),
      profile.role === 'VENDOR' ? Promise.resolve(0) : prisma.vendor.count({ where: { status: 'APPROVED', active: true, blacklisted: false } }),
      prisma.procurementRecord.findMany({ where: scope, orderBy: { updatedAt: 'desc' }, take: 8, select: { id: true, type: true, number: true, title: true, status: true, updatedAt: true } }),
      prisma.procurementRecord.findMany({ where: { AND: [scope, { createdAt: { gte: start } }] }, select: { createdAt: true, amount: true, type: true } }),
      prisma.procurementRecord.findMany({ where: { AND: [scope, { type: 'orders', createdAt: { gte: yearStart } }] }, select: { createdAt: true, amount: true } }),
    ]);
    const months = Array.from({ length: 12 }, (_, index) => { const date = new Date(start.getFullYear(), start.getMonth() + index, 1); const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`; return { month: key, value: 0, count: 0 }; });
    for (const row of timelineRows) { const key = `${row.createdAt.getFullYear()}-${String(row.createdAt.getMonth() + 1).padStart(2, '0')}`; const bucket = months.find(item => item.month === key); if (bucket) { bucket.count++; if (row.type === 'orders') bucket.value += Number(row.amount ?? 0); } }
    const years = Array.from({ length: 3 }, (_, index) => ({ year: now.getFullYear() - 2 + index, value: 0, count: 0 }));
    for (const row of yearlyRows) { const bucket = years.find(item => item.year === row.createdAt.getFullYear()); if (bucket) { bucket.count++; bucket.value += Number(row.amount ?? 0); } }
    const groupCount = (type: string) => groups.filter(item => item.type === type).reduce((sum, item) => sum + item._count.id, 0);
    const amount = (type: string) => groups.filter(item => item.type === type).reduce((sum, item) => sum + Number(item._sum.amount ?? 0), 0);
    const statusCounts = groups.map(item => ({ type: item.type, status: item.status, count: item._count.id }));
    return { totalProcurementValue: amount('orders'), budgetAllocation: budgets.reduce((sum, item) => sum + Number(item.allocation), 0), budgetSpent: budgets.reduce((sum, item) => sum + Number(item.spent), 0), requisitions: groupCount('requisitions'), orders: groupCount('orders'), activeTenders, expiringContracts, pendingApprovals: pendingApprovalRows[0]?.count ?? 0, vendors, timeline: months, yearlyTimeline: years, statusCounts, recent };
  }
}
