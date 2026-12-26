import {
  BadRequestException,
  Body,
  Controller,
  ConflictException,
  ForbiddenException,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Prisma, prisma, Role } from '@eproc/database';
import { z } from 'zod';
import { AuthGuard, AuthRequest } from './auth.guard';
import { can } from './permissions';

const divisionInput = z.object({
  name: z.string().trim().min(2).max(100),
  code: z
    .string()
    .trim()
    .min(2)
    .max(20)
    .regex(/^[A-Z0-9_-]+$/),
});
const categoryInput = z.object({
  name: z.string().trim().min(2).max(100),
  kind: z.enum(['GOODS', 'SERVICE']),
});
const catalogInput = z.object({
  code: z.string().trim().min(2).max(40).regex(/^[A-Z0-9_-]+$/),
  name: z.string().trim().min(2).max(200),
  kind: z.enum(['GOODS', 'SERVICE']),
  unit: z.string().trim().min(1).max(30),
  categoryId: z.string().uuid(),
  active: z.boolean().default(true),
});
const budgetInput = z.object({
  divisionId: z.string().uuid(),
  year: z.number().int().min(2020).max(2100),
  source: z.string().trim().min(2).max(100),
  allocation: z.number().nonnegative(),
});
const ruleInput = z
  .object({
    recordType: z.enum([
      'planning',
      'requisitions',
      'rfqs',
      'tenders',
      'evaluations',
      'orders',
      'contracts',
      'receipts',
      'invoices',
      'performance',
    ]),
    divisionId: z.string().uuid().nullable().optional(),
    minAmount: z.number().nonnegative(),
    maxAmount: z.number().nonnegative().nullable().optional(),
    step: z.number().int().positive(),
    role: z.nativeEnum(Role).refine((role) => !['VENDOR', 'REQUESTER'].includes(role)),
    active: z.boolean().default(true),
  })
  .refine(
    (value) => value.maxAmount == null || value.maxAmount >= value.minAmount,
    'Maximum amount must be at least minimum amount'
  )
  .refine((value) => can(value.role, value.recordType, 'read'), 'Approver role must be able to read the module');
const templateKind = z.enum(['PO', 'CONTRACT', 'BAST']);
const templateInput = z.object({
  kind: templateKind,
  name: z.string().trim().min(3).max(120),
  content: z.string().trim().min(10).max(20000),
  active: z.boolean().default(false),
});
const templateUpdate = templateInput.pick({ name: true, content: true, active: true }).partial();

@ApiTags('administration')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller('admin')
export class AdminController {
  private admin(request: AuthRequest) {
    if (request.profile.role !== 'SUPER_ADMIN') throw new ForbiddenException();
  }

  private async rejectOverlappingRule(tx: Prisma.TransactionClient, rule: z.infer<typeof ruleInput>, excludeId?: string) {
    if (!rule.active) return;
    const conflict = await tx.approvalRule.findFirst({
      where: {
        recordType: rule.recordType,
        divisionId: rule.divisionId ?? null,
        step: rule.step,
        active: true,
        ...(excludeId ? { id: { not: excludeId } } : {}),
        minAmount: rule.maxAmount == null ? undefined : { lte: rule.maxAmount },
        OR: [{ maxAmount: null }, { maxAmount: { gte: rule.minAmount } }],
      },
      select: { id: true },
    });
    if (conflict) throw new ConflictException('An active rule already covers this module, division, step and amount range');
  }

  @Get('divisions')
  divisions(@Req() request: AuthRequest) {
    this.admin(request);
    return prisma.division.findMany({ orderBy: { name: 'asc' } });
  }

  @Post('divisions')
  async createDivision(@Req() request: AuthRequest, @Body() body: unknown) {
    this.admin(request);
    const parsed = divisionInput.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return prisma.$transaction(async (tx) => {
      const item = await tx.division.create({ data: parsed.data });
      await tx.auditLog.create({
        data: {
          actorId: request.profile.id,
          action: 'CREATE_DIVISION',
          entity: 'division',
          entityId: item.id,
          after: parsed.data,
        },
      });
      return item;
    });
  }

  @Patch('divisions/:id')
  async updateDivision(@Req() request: AuthRequest, @Param('id') id: string, @Body() body: unknown) {
    this.admin(request);
    const parsed = divisionInput.partial().refine(value => Object.keys(value).length > 0, 'Provide a division field').safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return prisma.$transaction(async tx => {
      const before = await tx.division.findUniqueOrThrow({ where: { id } });
      const item = await tx.division.update({ where: { id }, data: parsed.data });
      await tx.auditLog.create({ data: { actorId: request.profile.id, action: 'UPDATE_DIVISION', entity: 'division', entityId: id, before: { name: before.name, code: before.code }, after: { name: item.name, code: item.code } } });
      return item;
    });
  }

  @Get('categories')
  categories(@Req() request: AuthRequest) {
    this.admin(request);
    return prisma.category.findMany({ orderBy: { name: 'asc' } });
  }

  @Post('categories')
  async createCategory(@Req() request: AuthRequest, @Body() body: unknown) {
    this.admin(request);
    const parsed = categoryInput.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return prisma.$transaction(async (tx) => {
      const item = await tx.category.create({ data: parsed.data });
      await tx.auditLog.create({
        data: {
          actorId: request.profile.id,
          action: 'CREATE_CATEGORY',
          entity: 'category',
          entityId: item.id,
          after: parsed.data,
        },
      });
      return item;
    });
  }

  @Patch('categories/:id')
  async updateCategory(@Req() request: AuthRequest, @Param('id') id: string, @Body() body: unknown) {
    this.admin(request);
    const parsed = categoryInput.partial().refine(value => Object.keys(value).length > 0, 'Provide a category field').safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return prisma.$transaction(async tx => {
      const before = await tx.category.findUniqueOrThrow({ where: { id } });
      if (parsed.data.kind && parsed.data.kind !== before.kind) {
        const [records, vendors, items] = await Promise.all([tx.procurementRecord.count({ where: { categoryId: id } }), tx.vendorCategory.count({ where: { categoryId: id } }), tx.catalogItem.count({ where: { categoryId: id } })]);
        if (records || vendors || items) throw new BadRequestException('Category kind cannot change after use');
      }
      const item = await tx.category.update({ where: { id }, data: parsed.data });
      await tx.auditLog.create({ data: { actorId: request.profile.id, action: 'UPDATE_CATEGORY', entity: 'category', entityId: id, before: { name: before.name, kind: before.kind }, after: { name: item.name, kind: item.kind } } });
      return item;
    });
  }

  @Get('items')
  items(@Req() request: AuthRequest) {
    if (!['SUPER_ADMIN', 'REQUESTER', 'PROCUREMENT_OFFICER', 'PROCUREMENT_MANAGER', 'AUDITOR'].includes(request.profile.role)) throw new ForbiddenException();
    return prisma.catalogItem.findMany({ where: request.profile.role === 'SUPER_ADMIN' || request.profile.role === 'AUDITOR' ? {} : { active: true }, include: { category: { select: { name: true } } }, orderBy: { code: 'asc' }, take: 500 });
  }

  @Post('items')
  async createItem(@Req() request: AuthRequest, @Body() body: unknown) {
    this.admin(request);
    const parsed = catalogInput.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return prisma.$transaction(async tx => {
      const category = await tx.category.findUnique({ where: { id: parsed.data.categoryId } });
      if (!category || category.kind !== parsed.data.kind) throw new BadRequestException('Item kind must match its category');
      const item = await tx.catalogItem.create({ data: parsed.data });
      await tx.auditLog.create({ data: { actorId: request.profile.id, action: 'CREATE_CATALOG_ITEM', entity: 'catalogItem', entityId: item.id, after: parsed.data } });
      return item;
    });
  }

  @Patch('items/:id')
  async updateItem(@Req() request: AuthRequest, @Param('id') id: string, @Body() body: unknown) {
    this.admin(request);
    const parsed = catalogInput.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return prisma.$transaction(async tx => {
      const before = await tx.catalogItem.findUniqueOrThrow({ where: { id } });
      const category = await tx.category.findUnique({ where: { id: parsed.data.categoryId } });
      if (!category || category.kind !== parsed.data.kind) throw new BadRequestException('Item kind must match its category');
      if ((before.code !== parsed.data.code || before.kind !== parsed.data.kind || before.categoryId !== parsed.data.categoryId || before.unit !== parsed.data.unit) && await tx.recordLine.count({ where: { catalogItemId: id } }))
        throw new BadRequestException('Code, kind, category and unit cannot change after the item is used');
      const item = await tx.catalogItem.update({ where: { id }, data: parsed.data });
      await tx.auditLog.create({ data: { actorId: request.profile.id, action: 'UPDATE_CATALOG_ITEM', entity: 'catalogItem', entityId: id, before: { code: before.code, name: before.name, kind: before.kind, unit: before.unit, active: before.active, categoryId: before.categoryId }, after: parsed.data } });
      return item;
    });
  }

  @Get('budgets')
  budgets(@Req() request: AuthRequest) {
    if (
      !['SUPER_ADMIN', 'FINANCE', 'PROCUREMENT_OFFICER', 'PROCUREMENT_MANAGER', 'AUDITOR'].includes(request.profile.role)
    )
      throw new ForbiddenException();
    return prisma.budget.findMany({
      include: { division: true },
      orderBy: [{ year: 'desc' }, { division: { name: 'asc' } }],
    });
  }

  @Post('budgets')
  async createBudget(@Req() request: AuthRequest, @Body() body: unknown) {
    if (!['SUPER_ADMIN', 'FINANCE'].includes(request.profile.role)) throw new ForbiddenException();
    const parsed = budgetInput.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return prisma.$transaction(async (tx) => {
      const item = await tx.budget.create({ data: parsed.data });
      await tx.auditLog.create({
        data: {
          actorId: request.profile.id,
          action: 'CREATE_BUDGET',
          entity: 'budget',
          entityId: item.id,
          after: parsed.data,
        },
      });
      return item;
    });
  }

  @Patch('budgets/:id')
  async updateBudget(@Req() request: AuthRequest, @Param('id') id: string, @Body() body: unknown) {
    if (!['SUPER_ADMIN', 'FINANCE'].includes(request.profile.role)) throw new ForbiddenException();
    const parsed = z.object({ allocation: z.number().nonnegative() }).safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return prisma.$transaction(async (tx) => {
      const before = await tx.budget.findUniqueOrThrow({ where: { id } });
      const plans = await tx.procurementRecord.aggregate({ where: { type: 'planning', budgetId: id, status: { not: 'CANCELLED' } }, _sum: { amount: true } });
      if (parsed.data.allocation < Number(before.committed) + Number(before.spent) || parsed.data.allocation < Number(plans._sum.amount ?? 0))
        throw new BadRequestException('Allocation cannot be below commitments, spend, or existing plans');
      const item = await tx.budget.update({ where: { id }, data: parsed.data });
      await tx.auditLog.create({
        data: {
          actorId: request.profile.id,
          action: 'UPDATE_BUDGET',
          entity: 'budget',
          entityId: id,
          before: { allocation: String(before.allocation) },
          after: { allocation: String(item.allocation) },
        },
      });
      return item;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  @Get('approval-rules')
  rules(@Req() request: AuthRequest) {
    if (!['SUPER_ADMIN', 'PROCUREMENT_MANAGER', 'AUDITOR'].includes(request.profile.role))
      throw new ForbiddenException();
    return prisma.approvalRule.findMany({ orderBy: [{ recordType: 'asc' }, { step: 'asc' }] });
  }

  @Post('approval-rules')
  async createRule(@Req() request: AuthRequest, @Body() body: unknown) {
    this.admin(request);
    const parsed = ruleInput.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return prisma.$transaction(async (tx) => {
      await this.rejectOverlappingRule(tx, parsed.data);
      const item = await tx.approvalRule.create({ data: parsed.data });
      await tx.auditLog.create({
        data: {
          actorId: request.profile.id,
          action: 'CREATE_APPROVAL_RULE',
          entity: 'approvalRule',
          entityId: item.id,
          after: { recordType: item.recordType, step: item.step, role: item.role },
        },
      });
      return item;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  @Patch('approval-rules/:id')
  async updateRule(@Req() request: AuthRequest, @Param('id') id: string, @Body() body: unknown) {
    this.admin(request);
    const parsed = ruleInput.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return prisma.$transaction(async (tx) => {
      await this.rejectOverlappingRule(tx, parsed.data, id);
      const item = await tx.approvalRule.update({ where: { id }, data: parsed.data });
      await tx.auditLog.create({
        data: {
          actorId: request.profile.id,
          action: 'UPDATE_APPROVAL_RULE',
          entity: 'approvalRule',
          entityId: id,
          after: { recordType: item.recordType, step: item.step, role: item.role },
        },
      });
      return item;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  @Get('templates/active/:kind')
  activeTemplate(@Req() request: AuthRequest, @Param('kind') raw: string) {
    const kind = templateKind.safeParse(raw);
    if (!kind.success) throw new BadRequestException('Unknown document template kind');
    const module = { PO: 'orders', CONTRACT: 'contracts', BAST: 'orders' } as const;
    if (!can(request.profile.role, module[kind.data], 'read')) throw new ForbiddenException();
    return prisma.documentTemplate.findFirst({ where: { kind: kind.data, active: true }, select: {
      id: true, kind: true, name: true, content: true, updatedAt: true,
    } });
  }

  @Get('templates')
  templates(@Req() request: AuthRequest) {
    this.admin(request);
    return prisma.documentTemplate.findMany({ orderBy: [{ kind: 'asc' }, { updatedAt: 'desc' }] });
  }

  @Post('templates')
  async createTemplate(@Req() request: AuthRequest, @Body() body: unknown) {
    this.admin(request);
    const parsed = templateInput.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return prisma.$transaction(async tx => {
      if (parsed.data.active) await tx.documentTemplate.updateMany({ where: {
        kind: parsed.data.kind, active: true,
      }, data: { active: false } });
      const item = await tx.documentTemplate.create({ data: parsed.data });
      await tx.auditLog.create({ data: {
        actorId: request.profile.id, action: 'CREATE_DOCUMENT_TEMPLATE', entity: 'documentTemplate',
        entityId: item.id, after: { kind: item.kind, name: item.name, active: item.active },
      } });
      return item;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  @Patch('templates/:id')
  async updateTemplate(@Req() request: AuthRequest, @Param('id') id: string, @Body() body: unknown) {
    this.admin(request);
    const parsed = templateUpdate.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return prisma.$transaction(async tx => {
      const before = await tx.documentTemplate.findUniqueOrThrow({ where: { id } });
      if (parsed.data.active) await tx.documentTemplate.updateMany({ where: {
        kind: before.kind, active: true, id: { not: id },
      }, data: { active: false } });
      const item = await tx.documentTemplate.update({ where: { id }, data: parsed.data });
      await tx.auditLog.create({ data: {
        actorId: request.profile.id, action: 'UPDATE_DOCUMENT_TEMPLATE', entity: 'documentTemplate',
        entityId: id, before: { name: before.name, active: before.active },
        after: { name: item.name, active: item.active },
      } });
      return item;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }
}
