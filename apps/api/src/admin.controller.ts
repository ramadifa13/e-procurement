import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { prisma, Role } from '@eproc/database';
import { z } from 'zod';
import { AuthGuard, AuthRequest } from './auth.guard';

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
  );

@ApiTags('administration')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller('admin')
export class AdminController {
  private admin(request: AuthRequest) {
    if (request.profile.role !== 'SUPER_ADMIN') throw new ForbiddenException();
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
      if (parsed.data.allocation < Number(before.committed) + Number(before.spent))
        throw new BadRequestException('Allocation cannot be below commitments and spend');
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
    });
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
    });
  }

  @Patch('approval-rules/:id')
  async updateRule(@Req() request: AuthRequest, @Param('id') id: string, @Body() body: unknown) {
    this.admin(request);
    const parsed = ruleInput.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return prisma.$transaction(async (tx) => {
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
    });
  }
}
