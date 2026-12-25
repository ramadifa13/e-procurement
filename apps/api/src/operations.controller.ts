import { BadRequestException, Body, Controller, ForbiddenException, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { prisma } from '@eproc/database';
import { z } from 'zod';
import { AuthGuard, AuthRequest } from './auth.guard';
import { can, modules } from './permissions';

@ApiTags('operations')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller('operations')
export class OperationsController {
  private requireRole(request: AuthRequest, roles: string[]) { if (request.profile.role !== 'SUPER_ADMIN' && !roles.includes(request.profile.role)) throw new ForbiddenException(); }

  @Get('me')
  me(@Req() request: AuthRequest) { return request.profile; }

  @Get('capabilities')
  capabilities(@Req() request: AuthRequest) {
    return Object.fromEntries(Object.keys(modules).map(key => [key, { read: can(request.profile.role, key as keyof typeof modules, 'read'), write: can(request.profile.role, key as keyof typeof modules, 'write') }]));
  }

  @Get('vendors')
  vendors(@Req() request: AuthRequest, @Query('search') search?: string) {
    this.requireRole(request, ['PROCUREMENT_OFFICER', 'PROCUREMENT_MANAGER', 'TENDER_COMMITTEE', 'MANAGEMENT', 'AUDITOR']);
    return prisma.vendor.findMany({ where: search ? { name: { contains: search, mode: 'insensitive' } } : {}, take: 100, orderBy: { name: 'asc' }, include: { categories: { include: { category: true } } } });
  }

  @Get('vendors/me')
  vendorMe(@Req() request: AuthRequest) {
    if (request.profile.role !== 'VENDOR' || !request.profile.vendorId) throw new ForbiddenException();
    return prisma.vendor.findUniqueOrThrow({ where: { id: request.profile.vendorId }, include: { categories: { include: { category: true } } } });
  }

  @Patch('vendors/me')
  async vendorSelfUpdate(@Req() request: AuthRequest, @Body() body: unknown) {
    if (request.profile.role !== 'VENDOR' || !request.profile.vendorId) throw new ForbiddenException();
    const result = z.object({ name: z.string().trim().min(2).optional(), taxId: z.string().trim().min(3).optional(), address: z.string().trim().min(5).optional(), phone: z.string().trim().min(5).optional() }).safeParse(body);
    if (!result.success) throw new BadRequestException(result.error.flatten());
    return prisma.$transaction(async tx => {
      const vendor = await tx.vendor.update({ where: { id: request.profile.vendorId! }, data: { ...result.data, status: 'IN_REVIEW' } });
      await tx.auditLog.create({ data: { actorId: request.profile.id, action: 'VENDOR_PROFILE_UPDATE', entity: 'vendor', entityId: vendor.id, after: { name: vendor.name, status: vendor.status } } });
      return vendor;
    });
  }

  @Post('vendors')
  vendorCreate(@Req() request: AuthRequest, @Body() body: unknown) {
    this.requireRole(request, ['PROCUREMENT_OFFICER']);
    const result = z.object({ name: z.string().min(2), email: z.string().email(), taxId: z.string().optional(), address: z.string().optional(), phone: z.string().optional() }).safeParse(body);
    if (!result.success) throw new BadRequestException(result.error.flatten());
    return prisma.vendor.create({ data: result.data });
  }

  @Get('vendors/:id')
  vendor(@Req() request: AuthRequest, @Param('id') id: string) {
    this.requireRole(request, ['PROCUREMENT_OFFICER', 'PROCUREMENT_MANAGER', 'TENDER_COMMITTEE', 'MANAGEMENT', 'AUDITOR']);
    return prisma.vendor.findUniqueOrThrow({ where: { id }, include: {
      categories: { include: { category: true } },
      records: { select: { id: true, number: true, type: true, status: true, amount: true, createdAt: true }, orderBy: { createdAt: 'desc' }, take: 20 },
    } });
  }

  @Patch('vendors/:id')
  async vendorUpdate(@Req() request: AuthRequest, @Param('id') id: string, @Body() body: unknown) {
    this.requireRole(request, ['PROCUREMENT_OFFICER', 'PROCUREMENT_MANAGER']);
    const result = z.object({ name: z.string().min(2).optional(), address: z.string().optional(), phone: z.string().optional(), status: z.enum(['IN_REVIEW', 'APPROVED', 'REJECTED', 'ACTIVE']).optional(), blacklisted: z.boolean().optional(), categoryIds: z.array(z.string().uuid()).max(100).optional(), reviewNote: z.string().trim().min(3).max(1000).optional() }).safeParse(body);
    if (!result.success) throw new BadRequestException(result.error.flatten());
    return prisma.$transaction(async tx => {
      const before = await tx.vendor.findUniqueOrThrow({ where: { id } });
      const { categoryIds, reviewNote, ...fields } = result.data;
      if ((fields.status === 'APPROVED' || fields.status === 'REJECTED' || fields.blacklisted === true) && !reviewNote) throw new BadRequestException('Review note is required for vendor decisions');
      if (fields.blacklisted === true) fields.status = 'REJECTED';
      const uniqueCategories = categoryIds ? [...new Set(categoryIds)] : undefined;
      if (uniqueCategories) {
        const count = await tx.category.count({ where: { id: { in: uniqueCategories } } });
        if (count !== uniqueCategories.length) throw new BadRequestException('Unknown vendor category');
      }
      if ((fields.status ?? before.status) === 'APPROVED') {
        if (fields.blacklisted ?? before.blacklisted) throw new BadRequestException('Blacklisted vendor cannot be approved');
        const categoryCount = uniqueCategories ? uniqueCategories.length : await tx.vendorCategory.count({ where: { vendorId: id } });
        if (!categoryCount) throw new BadRequestException('Assign at least one vendor category before approval');
        const documentCount = await tx.document.count({ where: { vendorId: id, purpose: { in: ['LEGAL', 'TAX', 'LICENSE'] }, OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] } });
        if (!documentCount) throw new BadRequestException('A current legal document is required before approval');
      }
      if (uniqueCategories) {
        await tx.vendorCategory.deleteMany({ where: { vendorId: id } });
        if (uniqueCategories.length) await tx.vendorCategory.createMany({ data: uniqueCategories.map(categoryId => ({ vendorId: id, categoryId })) });
      }
      const after = await tx.vendor.update({ where: { id }, data: fields, include: { categories: { include: { category: true } } } });
      await tx.auditLog.create({ data: { actorId: request.profile.id, action: 'UPDATE_VENDOR', entity: 'vendor', entityId: id, before: { status: before.status, blacklisted: before.blacklisted }, after: { status: after.status, blacklisted: after.blacklisted, categoryIds: after.categories.map(item => item.categoryId), ...(reviewNote ? { reviewNote } : {}) } } });
      return after;
    });
  }

  @Get('notifications')
  notifications(@Req() request: AuthRequest) { return prisma.notification.findMany({ where: { userId: request.profile.id }, orderBy: { createdAt: 'desc' }, take: 50 }); }

  @Patch('notifications/:id/read')
  notificationRead(@Req() request: AuthRequest, @Param('id') id: string) { return prisma.notification.update({ where: { id, userId: request.profile.id }, data: { readAt: new Date() } }); }

  @Get('reports/summary')
  async summary(@Req() request: AuthRequest) {
    this.requireRole(request, ['PROCUREMENT_MANAGER', 'FINANCE', 'MANAGEMENT', 'AUDITOR']);
    const [groups, budgets, vendorCount] = await prisma.$transaction([prisma.procurementRecord.groupBy({ by: ['type', 'status'], orderBy: [{ type: 'asc' }, { status: 'asc' }], _count: { id: true }, _sum: { amount: true } }), prisma.budget.findMany({ include: { division: true } }), prisma.vendor.count()]);
    return { groups, budgets, vendorCount };
  }

  @Get('audit')
  audit(@Req() request: AuthRequest) { this.requireRole(request, ['AUDITOR', 'SUPER_ADMIN']); return prisma.auditLog.findMany({ orderBy: { createdAt: 'desc' }, take: 100 }); }

  @Get('divisions')
  divisions(@Req() request: AuthRequest) { this.requireRole(request, ['PROCUREMENT_OFFICER', 'PROCUREMENT_MANAGER', 'FINANCE', 'MANAGEMENT', 'AUDITOR']); return prisma.division.findMany({ orderBy: { name: 'asc' } }); }

  @Get('categories')
  categories(@Req() request: AuthRequest) { this.requireRole(request, ['REQUESTER', 'PROCUREMENT_OFFICER', 'PROCUREMENT_MANAGER', 'TENDER_COMMITTEE', 'FINANCE', 'MANAGEMENT', 'VENDOR', 'AUDITOR']); return prisma.category.findMany({ orderBy: { name: 'asc' } }); }
}
