import { BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get, NotFoundException, Param, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Prisma, prisma } from '@eproc/database';
import { z } from 'zod';
import { AuthGuard, AuthRequest } from './auth.guard';
import { performanceKeys, scorePerformance } from './performance.math';

const dimension = z.number().min(0).max(100);
const dimensions = z.object({ quality: dimension, timeliness: dimension, price: dimension, compliance: dimension, service: dimension });
const policyInput = dimensions.extend({ continueMin: dimension, improveMin: dimension }).refine(value => Math.abs(performanceKeys.reduce((sum, key) => sum + value[key], 0) - 100) < 0.0001 && value.improveMin < value.continueMin, 'Weights must total 100 and thresholds must ascend');
const reviewInput = dimensions.extend({ orderId: z.string().uuid(), period: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/), notes: z.string().trim().max(3000).optional() });

@ApiTags('vendor-performance')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller('performance')
export class PerformanceController {
  private read(request: AuthRequest) { if (!['SUPER_ADMIN', 'PROCUREMENT_OFFICER', 'PROCUREMENT_MANAGER', 'MANAGEMENT', 'AUDITOR'].includes(request.profile.role)) throw new ForbiddenException(); }
  private write(request: AuthRequest) { if (!['SUPER_ADMIN', 'PROCUREMENT_OFFICER', 'PROCUREMENT_MANAGER'].includes(request.profile.role)) throw new ForbiddenException(); }

  @Get('weights')
  weights(@Req() request: AuthRequest) { this.read(request); return prisma.performanceWeights.findUnique({ where: { activeKey: 'current' } }); }

  @Post('weights')
  async setWeights(@Req() request: AuthRequest, @Body() body: unknown) {
    if (!['SUPER_ADMIN', 'PROCUREMENT_MANAGER'].includes(request.profile.role)) throw new ForbiddenException();
    const parsed = policyInput.safeParse(body); if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return prisma.$transaction(async tx => {
      await tx.performanceWeights.updateMany({ where: { activeKey: 'current' }, data: { activeKey: null } });
      const policy = await tx.performanceWeights.create({ data: { ...parsed.data, activeKey: 'current' } });
      await tx.auditLog.create({ data: { actorId: request.profile.id, action: 'SET_PERFORMANCE_WEIGHTS', entity: 'performanceWeights', entityId: policy.id, after: parsed.data } });
      return policy;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  @Get('scorecards')
  async scorecards(@Req() request: AuthRequest) {
    this.read(request);
    const groups = await prisma.performanceReview.groupBy({ by: ['vendorId'], _avg: { total: true }, _count: { id: true }, orderBy: { _avg: { total: 'desc' } } });
    const vendors = await prisma.vendor.findMany({ where: { id: { in: groups.map(group => group.vendorId) } }, select: { id: true, name: true, status: true, blacklisted: true } });
    return groups.map((group, index) => ({ rank: index + 1, vendorId: group.vendorId, vendorName: vendors.find(vendor => vendor.id === group.vendorId)?.name ?? 'Unknown vendor', average: group._avg.total, reviews: group._count.id }));
  }

  @Get('eligible-orders')
  async eligibleOrders(@Req() request: AuthRequest) {
    this.write(request);
    const received = await prisma.receipt.groupBy({ by: ['recordId'], where: { accepted: true, returned: false } });
    return prisma.procurementRecord.findMany({ where: { id: { in: received.map(item => item.recordId) }, type: 'orders', status: { in: ['APPROVED', 'ACTIVE', 'COMPLETED'] }, vendorId: { not: null } }, include: { vendor: true }, orderBy: [{ createdAt: 'desc' }, { id: 'asc' }] });
  }

  @Get('vendors/:id')
  async vendorScorecard(@Req() request: AuthRequest, @Param('id') id: string) {
    this.read(request);
    const vendor = await prisma.vendor.findUnique({ where: { id } });
    if (!vendor) throw new NotFoundException();
    const [reviews, aggregate] = await prisma.$transaction([prisma.performanceReview.findMany({ where: { vendorId: id }, orderBy: { createdAt: 'desc' } }), prisma.performanceReview.aggregate({ where: { vendorId: id }, _avg: { total: true }, _count: { id: true } })]);
    return { vendor, reviews, average: aggregate._avg.total, count: aggregate._count.id };
  }

  @Post('reviews')
  async createReview(@Req() request: AuthRequest, @Body() body: unknown) {
    this.write(request);
    const parsed = reviewInput.safeParse(body); if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    const scores = Object.fromEntries(performanceKeys.map(key => [key, parsed.data[key]])) as Record<(typeof performanceKeys)[number], number>;
    return prisma.$transaction(async tx => {
      const order = await tx.procurementRecord.findUnique({ where: { id: parsed.data.orderId } });
      if (!order || order.type !== 'orders' || !order.vendorId || !['APPROVED', 'ACTIVE', 'COMPLETED'].includes(order.status)) throw new ConflictException('Approved vendor purchase order required');
      if (!(await tx.receipt.count({ where: { recordId: order.id, accepted: true, returned: false } }))) throw new ConflictException('At least one accepted, non-returned receipt is required');
      const policy = await tx.performanceWeights.findUnique({ where: { activeKey: 'current' } });
      if (!policy) throw new ConflictException('Configure performance weights first');
      const weights = { ...Object.fromEntries(performanceKeys.map(key => [key, Number(policy[key])])), continueMin: Number(policy.continueMin), improveMin: Number(policy.improveMin) } as Parameters<typeof scorePerformance>[1];
      const result = scorePerformance(scores, weights);
      const review = await tx.performanceReview.create({ data: { vendorId: order.vendorId!, orderId: order.id, period: parsed.data.period, ...scores, ...result, notes: parsed.data.notes, reviewerId: request.profile.id } });
      await tx.auditLog.create({ data: { actorId: request.profile.id, action: 'EVALUATE_VENDOR', entity: 'performanceReview', entityId: review.id, after: { vendorId: review.vendorId, total: String(review.total), recommendation: review.recommendation } } });
      return review;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }
}
