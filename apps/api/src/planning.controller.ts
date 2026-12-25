import { BadRequestException, Controller, ForbiddenException, Get, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { prisma } from '@eproc/database';
import { z } from 'zod';
import { AuthGuard, AuthRequest } from './auth.guard';
import { can } from './permissions';

@ApiTags('planning')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller('planning')
export class PlanningController {
  @Get('overview')
  async overview(@Req() request: AuthRequest, @Query('year') rawYear?: string) {
    if (!can(request.profile.role, 'planning', 'read')) throw new ForbiddenException();
    const parsed = z.coerce.number().int().min(2020).max(2100).safeParse(rawYear ?? new Date().getFullYear());
    if (!parsed.success) throw new BadRequestException('Year must be between 2020 and 2100');
    if (request.profile.role === 'REQUESTER' && !request.profile.divisionId)
      throw new ForbiddenException('Requester has no assigned division');
    const budgets = await prisma.budget.findMany({
      where: { year: parsed.data, ...(request.profile.role === 'REQUESTER' ? { divisionId: request.profile.divisionId! } : {}) },
      include: { division: { select: { id: true, name: true } } },
      orderBy: [{ division: { name: 'asc' } }, { source: 'asc' }],
    });
    const ids = budgets.map(budget => budget.id);
    const plans = ids.length ? await prisma.procurementRecord.groupBy({
      by: ['budgetId', 'categoryId', 'status'],
      where: { type: 'planning', budgetId: { in: ids }, status: { not: 'CANCELLED' } },
      _sum: { amount: true }, _count: { id: true },
    }) : [];
    const categoryIds = [...new Set(plans.map(plan => plan.categoryId).filter((id): id is string => !!id))];
    const categories = categoryIds.length ? await prisma.category.findMany({
      where: { id: { in: categoryIds } }, select: { id: true, name: true },
    }) : [];
    const categoryNames = new Map(categories.map(category => [category.id, category.name]));
    const rows = budgets.map(budget => {
      const related = plans.filter(plan => plan.budgetId === budget.id);
      const planned = related.reduce((sum, plan) => sum + Number(plan._sum.amount ?? 0), 0);
      const approvedPlanned = related.filter(plan => plan.status === 'APPROVED')
        .reduce((sum, plan) => sum + Number(plan._sum.amount ?? 0), 0);
      return {
        id: budget.id, division: budget.division.name, source: budget.source, year: budget.year,
        allocation: Number(budget.allocation), planned, approvedPlanned,
        committed: Number(budget.committed), spent: Number(budget.spent),
        available: Number(budget.allocation) - Number(budget.committed) - Number(budget.spent),
        planCount: related.reduce((sum, plan) => sum + plan._count.id, 0),
      };
    });
    const byCategory = categoryIds.map(id => ({
      id, name: categoryNames.get(id) ?? 'Unknown category',
      planned: plans.filter(plan => plan.categoryId === id)
        .reduce((sum, plan) => sum + Number(plan._sum.amount ?? 0), 0),
      approvedPlanned: plans.filter(plan => plan.categoryId === id && plan.status === 'APPROVED')
        .reduce((sum, plan) => sum + Number(plan._sum.amount ?? 0), 0),
    })).sort((a, b) => b.planned - a.planned);
    return {
      year: parsed.data, budgets: rows, byCategory,
      totals: rows.reduce((totals, row) => ({
        allocation: totals.allocation + row.allocation,
        planned: totals.planned + row.planned,
        approvedPlanned: totals.approvedPlanned + row.approvedPlanned,
        committed: totals.committed + row.committed,
        spent: totals.spent + row.spent,
        available: totals.available + row.available,
      }), { allocation: 0, planned: 0, approvedPlanned: 0, committed: 0, spent: 0, available: 0 }),
    };
  }
}
