import { BadRequestException, Body, Controller, ForbiddenException, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Prisma, prisma } from '@eproc/database';
import { z } from 'zod';
import { AuthGuard, AuthRequest } from './auth.guard';
import { can, modules } from './permissions';
import { currentVendorDocumentWhere } from './vendor-eligibility';

const withEligibility = <T extends { status: string; active: boolean; blacklisted: boolean; categories: unknown[]; documents: unknown[] }>(vendor: T) => ({
  ...vendor,
  eligible: vendor.status === 'APPROVED' && vendor.active && !vendor.blacklisted && vendor.categories.length > 0 && vendor.documents.length > 0,
});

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
  async vendors(@Req() request: AuthRequest, @Query('search') search?: string) {
    this.requireRole(request, ['PROCUREMENT_OFFICER', 'PROCUREMENT_MANAGER', 'TENDER_COMMITTEE', 'MANAGEMENT', 'AUDITOR']);
    const vendors = await prisma.vendor.findMany({ where: search ? { name: { contains: search, mode: 'insensitive' } } : {}, orderBy: [{ name: 'asc' }, { id: 'asc' }], include: { categories: { include: { category: true } }, documents: { where: currentVendorDocumentWhere(), select: { id: true } } } });
    return vendors.map(withEligibility);
  }

  @Get('vendors/me')
  async vendorMe(@Req() request: AuthRequest) {
    if (request.profile.role !== 'VENDOR' || !request.profile.vendorId) throw new ForbiddenException();
    const vendor = await prisma.vendor.findUniqueOrThrow({ where: { id: request.profile.vendorId }, include: { categories: { include: { category: true } }, documents: { where: currentVendorDocumentWhere(), select: { id: true } } } });
    return withEligibility(vendor);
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
  async vendorCreate(@Req() request: AuthRequest, @Body() body: unknown) {
    this.requireRole(request, ['PROCUREMENT_OFFICER']);
    const result = z.object({ name: z.string().trim().min(2).max(200), email: z.string().trim().email().max(320), taxId: z.string().trim().min(3).max(100).optional(), address: z.string().trim().max(1000).optional(), phone: z.string().trim().max(50).optional() }).safeParse(body);
    if (!result.success) throw new BadRequestException(result.error.flatten());
    return prisma.$transaction(async tx => {
      const vendor = await tx.vendor.create({ data: result.data });
      await tx.auditLog.create({ data: { actorId: request.profile.id, action: 'CREATE_VENDOR', entity: 'vendor', entityId: vendor.id, after: { name: vendor.name, email: vendor.email } } });
      return vendor;
    });
  }

  @Get('vendors/:id')
  async vendor(@Req() request: AuthRequest, @Param('id') id: string) {
    this.requireRole(request, ['PROCUREMENT_OFFICER', 'PROCUREMENT_MANAGER', 'TENDER_COMMITTEE', 'MANAGEMENT', 'AUDITOR']);
    const vendor = await prisma.vendor.findUniqueOrThrow({ where: { id }, include: {
      categories: { include: { category: true } },
      documents: { where: currentVendorDocumentWhere(), select: { id: true } },
      records: { select: { id: true, number: true, type: true, status: true, amount: true, createdAt: true }, orderBy: { createdAt: 'desc' }, take: 20 },
    } });
    return withEligibility(vendor);
  }

  @Patch('vendors/:id')
  async vendorUpdate(@Req() request: AuthRequest, @Param('id') id: string, @Body() body: unknown) {
    this.requireRole(request, ['PROCUREMENT_OFFICER', 'PROCUREMENT_MANAGER']);
    const result = z.object({ name: z.string().min(2).optional(), address: z.string().optional(), phone: z.string().optional(), status: z.enum(['IN_REVIEW', 'APPROVED', 'REJECTED']).optional(), active: z.boolean().optional(), blacklisted: z.boolean().optional(), categoryIds: z.array(z.string().uuid()).max(100).optional(), reviewNote: z.string().trim().min(3).max(1000).optional() }).safeParse(body);
    if (!result.success) throw new BadRequestException(result.error.flatten());
    return prisma.$transaction(async tx => {
      const before = await tx.vendor.findUniqueOrThrow({ where: { id } });
      const { categoryIds, reviewNote, ...fields } = result.data;
      if ((fields.status !== undefined && fields.status !== before.status) || (fields.active !== undefined && fields.active !== before.active) || (fields.blacklisted !== undefined && fields.blacklisted !== before.blacklisted)) {
        if (!reviewNote) throw new BadRequestException('Review note is required for vendor decisions');
      }
      if (fields.blacklisted === true) fields.status = 'REJECTED';
      const uniqueCategories = categoryIds ? [...new Set(categoryIds)] : undefined;
      if (uniqueCategories) {
        const count = await tx.category.count({ where: { id: { in: uniqueCategories } } });
        if (count !== uniqueCategories.length) throw new BadRequestException('Unknown vendor category');
      }
      if ((fields.status ?? before.status) === 'APPROVED' && (fields.status === 'APPROVED' || fields.active === true || (uniqueCategories !== undefined && (fields.active ?? before.active)))) {
        if (fields.blacklisted ?? before.blacklisted) throw new BadRequestException('Blacklisted vendor cannot be approved');
        const categoryCount = uniqueCategories ? uniqueCategories.length : await tx.vendorCategory.count({ where: { vendorId: id } });
        if (!categoryCount) throw new BadRequestException('Assign at least one vendor category before approval');
        const documentCount = await tx.document.count({ where: { vendorId: id, ...currentVendorDocumentWhere() } });
        if (!documentCount) throw new BadRequestException('A current legal document is required before approval');
      }
      if (uniqueCategories) {
        await tx.vendorCategory.deleteMany({ where: { vendorId: id } });
        if (uniqueCategories.length) await tx.vendorCategory.createMany({ data: uniqueCategories.map(categoryId => ({ vendorId: id, categoryId })) });
      }
      const after = await tx.vendor.update({ where: { id }, data: fields, include: { categories: { include: { category: true } } } });
      await tx.auditLog.create({ data: { actorId: request.profile.id, action: 'UPDATE_VENDOR', entity: 'vendor', entityId: id, before: { status: before.status, active: before.active, blacklisted: before.blacklisted }, after: { status: after.status, active: after.active, blacklisted: after.blacklisted, categoryIds: after.categories.map(item => item.categoryId), ...(reviewNote ? { reviewNote } : {}) } } });
      return after;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  @Get('vendors/:id/history')
  async vendorHistory(@Req() request: AuthRequest, @Param('id') id: string, @Query('page') rawPage?: string) {
    this.requireRole(request, ['PROCUREMENT_OFFICER', 'PROCUREMENT_MANAGER', 'TENDER_COMMITTEE', 'MANAGEMENT', 'AUDITOR']);
    await prisma.vendor.findUniqueOrThrow({ where: { id }, select: { id: true } });
    const page = rawPage === undefined ? 1 : Number(rawPage);
    if (!Number.isSafeInteger(page) || page < 1) throw new BadRequestException('Invalid history page');
    const where = { entity: 'vendor', entityId: id };
    const [items, total] = await prisma.$transaction([
      prisma.auditLog.findMany({ where, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip: (page - 1) * 100, take: 100 }),
      prisma.auditLog.count({ where }),
    ]);
    return { items, total, page };
  }

  @Get('notifications')
  async notifications(@Req() request: AuthRequest, @Query() query: { page?: string; pageSize?: string; search?: string; status?: string; sort?: string }) {
    const page = query.page === undefined ? 1 : Number(query.page);
    const pageSize = query.pageSize === undefined ? 10 : Number(query.pageSize);
    if (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 100) throw new BadRequestException('Invalid pagination');
    if (query.status && !['all', 'READ', 'UNREAD'].includes(query.status)) throw new BadRequestException('Invalid notification status');
    if (query.sort && !['newest', 'oldest', 'title'].includes(query.sort)) throw new BadRequestException('Invalid notification sort');
    const search = query.search?.trim().slice(0, 200);
    const where: Prisma.NotificationWhereInput = {
      userId: request.profile.id,
      ...(query.status === 'READ' ? { readAt: { not: null } } : query.status === 'UNREAD' ? { readAt: null } : {}),
      ...(search ? { OR: [{ title: { contains: search, mode: Prisma.QueryMode.insensitive } }, { message: { contains: search, mode: Prisma.QueryMode.insensitive } }] } : {}),
    };
    const orderBy: Prisma.NotificationOrderByWithRelationInput[] = query.sort === 'title' ? [{ title: 'asc' }, { id: 'asc' }] : [{ createdAt: query.sort === 'oldest' ? 'asc' : 'desc' }, { id: 'asc' }];
    const [items, total, unreadCount] = await prisma.$transaction([prisma.notification.findMany({ where, orderBy, skip: (page - 1) * pageSize, take: pageSize }), prisma.notification.count({ where }), prisma.notification.count({ where: { userId: request.profile.id, readAt: null } })]);
    return { items, total, unreadCount, page, pageSize };
  }

  @Get('notifications/unread-count')
  async unreadNotificationCount(@Req() request: AuthRequest) {
    return { count: await prisma.notification.count({ where: { userId: request.profile.id, readAt: null } }) };
  }

  @Patch('notifications/:id/read')
  notificationRead(@Req() request: AuthRequest, @Param('id') id: string) { return prisma.notification.update({ where: { id, userId: request.profile.id }, data: { readAt: new Date() } }); }

  @Patch('notifications/read-all')
  notificationReadAll(@Req() request: AuthRequest) { return prisma.notification.updateMany({ where: { userId: request.profile.id, readAt: null }, data: { readAt: new Date() } }); }

  @Get('reports/summary')
  async summary(@Req() request: AuthRequest) {
    this.requireRole(request, ['PROCUREMENT_MANAGER', 'FINANCE', 'MANAGEMENT', 'AUDITOR']);
    const [groups, budgets, vendorCount] = await prisma.$transaction([prisma.procurementRecord.groupBy({ by: ['type', 'status'], orderBy: [{ type: 'asc' }, { status: 'asc' }], _count: { id: true }, _sum: { amount: true } }), prisma.budget.findMany({ include: { division: true } }), prisma.vendor.count()]);
    return { groups, budgets, vendorCount };
  }

  @Get('audit')
  async audit(@Req() request: AuthRequest, @Query() query: { page?: string; pageSize?: string; search?: string; sort?: string }) {
    this.requireRole(request, ['AUDITOR', 'SUPER_ADMIN']);
    const page = query.page === undefined ? 1 : Number(query.page);
    const pageSize = query.pageSize === undefined ? 10 : Number(query.pageSize);
    if (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 100) throw new BadRequestException('Invalid pagination');
    if (query.sort && !['newest', 'oldest'].includes(query.sort)) throw new BadRequestException('Invalid audit sort');
    const search = query.search?.trim().slice(0, 200);
    const where: Prisma.AuditLogWhereInput = search ? { OR: [{ action: { contains: search, mode: Prisma.QueryMode.insensitive } }, { entity: { contains: search, mode: Prisma.QueryMode.insensitive } }, { entityId: { contains: search, mode: Prisma.QueryMode.insensitive } }] } : {};
    const [items, total] = await prisma.$transaction([prisma.auditLog.findMany({ where, orderBy: [{ createdAt: query.sort === 'oldest' ? 'asc' : 'desc' }, { id: 'asc' }], skip: (page - 1) * pageSize, take: pageSize, select: { id: true, action: true, entity: true, entityId: true, createdAt: true } }), prisma.auditLog.count({ where })]);
    return { items, total, page, pageSize };
  }

  @Get('divisions')
  divisions(@Req() request: AuthRequest) { this.requireRole(request, ['PROCUREMENT_OFFICER', 'PROCUREMENT_MANAGER', 'FINANCE', 'MANAGEMENT', 'AUDITOR']); return prisma.division.findMany({ orderBy: { name: 'asc' } }); }

  @Get('categories')
  categories(@Req() request: AuthRequest) { this.requireRole(request, ['REQUESTER', 'PROCUREMENT_OFFICER', 'PROCUREMENT_MANAGER', 'TENDER_COMMITTEE', 'FINANCE', 'MANAGEMENT', 'VENDOR', 'AUDITOR']); return prisma.category.findMany({ orderBy: { name: 'asc' } }); }
}
