import { BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get, NotFoundException, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Prisma, prisma } from '@eproc/database';
import { z } from 'zod';
import { AuthGuard, AuthRequest } from './auth.guard';

const dateRange = z.object({ startsAt: z.coerce.date(), dueAt: z.coerce.date() }).refine(value => value.dueAt > value.startsAt, 'End date must be after start date');
const fromOrderInput = dateRange.and(z.object({ orderId: z.string().uuid(), title: z.string().trim().min(3).max(200), description: z.string().trim().max(10000).optional(), paymentTerms: z.string().trim().min(3).max(2000) }));
const milestoneInput = z.object({ title: z.string().trim().min(3).max(200), dueAt: z.coerce.date(), amount: z.number().nonnegative().default(0) });
const obligationInput = z.object({ title: z.string().trim().min(3).max(200), dueAt: z.coerce.date() });
const addendumInput = z.object({ description: z.string().trim().min(5).max(5000), deltaAmount: z.number().default(0), newDueAt: z.coerce.date().optional() }).refine(value => value.deltaAmount !== 0 || !!value.newDueAt, 'Specify a value or date change');

@ApiTags('contracts')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller('contracts')
export class ContractsController {
  private require(request: AuthRequest, roles: string[]) { if (request.profile.role !== 'SUPER_ADMIN' && !roles.includes(request.profile.role)) throw new ForbiddenException(); }

  private async contract(request: AuthRequest, id: string) {
    const contract = await prisma.procurementRecord.findUnique({ where: { id }, include: { milestones: { orderBy: { dueAt: 'asc' } }, obligations: { orderBy: { dueAt: 'asc' } }, addenda: { orderBy: { createdAt: 'desc' } }, children: { where: { type: 'contracts' }, select: { id: true, number: true, status: true, startsAt: true, dueAt: true }, orderBy: { createdAt: 'desc' } }, vendor: true } });
    if (!contract || contract.type !== 'contracts') throw new NotFoundException('Contract not found');
    if (request.profile.role === 'VENDOR' && (!request.profile.vendorId || contract.vendorId !== request.profile.vendorId || !['ACTIVE', 'COMPLETED'].includes(contract.status))) throw new ForbiddenException();
    this.require(request, ['LEGAL', 'PROCUREMENT_OFFICER', 'PROCUREMENT_MANAGER', 'VENDOR', 'MANAGEMENT', 'AUDITOR']);
    return contract;
  }

  @Post('from-order')
  async fromOrder(@Req() request: AuthRequest, @Body() body: unknown) {
    this.require(request, ['LEGAL']);
    const parsed = fromOrderInput.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return prisma.$transaction(async tx => {
      const order = await tx.procurementRecord.findUnique({ where: { id: parsed.data.orderId } });
      if (!order || order.type !== 'orders' || !['APPROVED', 'ACTIVE'].includes(order.status) || !order.vendorId || !order.amount) throw new ConflictException('Approved purchase order with a vendor required');
      const existing = await tx.procurementRecord.count({ where: { type: 'contracts', parentId: order.id, status: { not: 'CANCELLED' } } });
      if (existing) throw new ConflictException('A contract already exists for this order');
      const contract = await tx.procurementRecord.create({ data: { number: `CTR-${new Date().getFullYear()}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`, type: 'contracts', title: parsed.data.title, description: parsed.data.description, ownerId: request.profile.id, parentId: order.id, vendorId: order.vendorId, divisionId: order.divisionId, categoryId: order.categoryId, budgetId: order.budgetId, amount: order.amount, startsAt: parsed.data.startsAt, dueAt: parsed.data.dueAt, data: { paymentTerms: parsed.data.paymentTerms } } });
      await tx.auditLog.create({ data: { actorId: request.profile.id, action: 'CREATE_CONTRACT', entity: 'contracts', entityId: contract.id, after: { orderId: order.id, amount: String(contract.amount) } } });
      return contract;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  @Get(':id')
  get(@Req() request: AuthRequest, @Param('id') id: string) { return this.contract(request, id); }

  @Post(':id/activate')
  async activate(@Req() request: AuthRequest, @Param('id') id: string) {
    this.require(request, ['LEGAL']); await this.contract(request, id);
    return prisma.$transaction(async tx => { const current = await tx.procurementRecord.findFirst({ where: { id, type: 'contracts', status: 'APPROVED' } }); if (!current) throw new ConflictException('Approved contract required'); const updated = await tx.procurementRecord.update({ where: { id, type: 'contracts', status: 'APPROVED' }, data: { status: 'ACTIVE' } }); await tx.auditLog.create({ data: { actorId: request.profile.id, action: 'ACTIVATE_CONTRACT', entity: 'contracts', entityId: id } }); return updated; }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  @Post(':id/milestones')
  async milestone(@Req() request: AuthRequest, @Param('id') id: string, @Body() body: unknown) {
    this.require(request, ['LEGAL']); const contract = await this.contract(request, id);
    if (!['DRAFT', 'APPROVED', 'ACTIVE'].includes(contract.status)) throw new ConflictException('Contract is closed');
    const parsed = milestoneInput.safeParse(body); if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    if (contract.dueAt && parsed.data.dueAt > contract.dueAt) throw new BadRequestException('Milestone exceeds contract end date');
    return prisma.$transaction(async tx => { const current = await tx.procurementRecord.findUnique({ where: { id } }); if (!current || !['DRAFT', 'APPROVED', 'ACTIVE'].includes(current.status) || (current.dueAt && parsed.data.dueAt > current.dueAt)) throw new ConflictException('Contract is closed or milestone exceeds its end date'); const item = await tx.contractMilestone.create({ data: { contractId: id, ...parsed.data } }); await tx.auditLog.create({ data: { actorId: request.profile.id, action: 'CREATE_MILESTONE', entity: 'contractMilestone', entityId: item.id, after: { contractId: id, title: item.title } } }); return item; }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  @Patch(':id/milestones/:milestoneId/complete')
  async completeMilestone(@Req() request: AuthRequest, @Param('id') id: string, @Param('milestoneId') milestoneId: string, @Body() body: unknown) {
    this.require(request, ['LEGAL']); await this.contract(request, id);
    const parsed = z.object({ note: z.string().trim().min(3).max(2000).optional() }).safeParse(body); if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return prisma.$transaction(async tx => { const current = await tx.procurementRecord.findUnique({ where: { id } }); if (!current || current.status !== 'ACTIVE') throw new ConflictException('Active contract required'); const item = await tx.contractMilestone.findFirst({ where: { id: milestoneId, contractId: id, status: 'OPEN' } }); if (!item) throw new ConflictException('Open milestone not found'); const updated = await tx.contractMilestone.update({ where: { id: item.id, status: 'OPEN' }, data: { status: 'COMPLETED', completedAt: new Date(), note: parsed.data.note } }); await tx.auditLog.create({ data: { actorId: request.profile.id, action: 'COMPLETE_MILESTONE', entity: 'contractMilestone', entityId: item.id } }); return updated; }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  @Post(':id/obligations')
  async obligation(@Req() request: AuthRequest, @Param('id') id: string, @Body() body: unknown) {
    this.require(request, ['LEGAL']); const contract = await this.contract(request, id);
    if (!['DRAFT', 'APPROVED', 'ACTIVE'].includes(contract.status)) throw new ConflictException('Contract is closed');
    const parsed = obligationInput.safeParse(body); if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    if (contract.dueAt && parsed.data.dueAt > contract.dueAt) throw new BadRequestException('Obligation exceeds contract end date');
    return prisma.$transaction(async tx => { const current = await tx.procurementRecord.findUnique({ where: { id } }); if (!current || !['DRAFT', 'APPROVED', 'ACTIVE'].includes(current.status) || (current.dueAt && parsed.data.dueAt > current.dueAt)) throw new ConflictException('Contract is closed or obligation exceeds its end date'); const item = await tx.contractObligation.create({ data: { contractId: id, ...parsed.data } }); await tx.auditLog.create({ data: { actorId: request.profile.id, action: 'CREATE_OBLIGATION', entity: 'contractObligation', entityId: item.id } }); return item; }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  @Patch(':id/obligations/:obligationId/submit')
  async submitObligation(@Req() request: AuthRequest, @Param('id') id: string, @Param('obligationId') obligationId: string, @Body() body: unknown) {
    this.require(request, ['VENDOR', 'LEGAL']); const contract = await this.contract(request, id);
    if (contract.status !== 'ACTIVE') throw new ConflictException('Active contract required');
    const parsed = z.object({ note: z.string().trim().min(3).max(2000) }).safeParse(body); if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return prisma.$transaction(async tx => { const current = await tx.procurementRecord.findUnique({ where: { id } }); if (!current || current.type !== 'contracts' || current.status !== 'ACTIVE') throw new ConflictException('Active contract required'); if (request.profile.role === 'VENDOR' && (!request.profile.vendorId || current.vendorId !== request.profile.vendorId)) throw new ForbiddenException(); const item = await tx.contractObligation.findFirst({ where: { id: obligationId, contractId: id, status: 'OPEN' } }); if (!item) throw new ConflictException('Open obligation not found'); const updated = await tx.contractObligation.update({ where: { id: item.id, status: 'OPEN' }, data: { status: 'SUBMITTED', note: parsed.data.note } }); await tx.auditLog.create({ data: { actorId: request.profile.id, action: 'SUBMIT_OBLIGATION', entity: 'contractObligation', entityId: item.id, after: { note: parsed.data.note } } }); return updated; }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  @Patch(':id/obligations/:obligationId/verify')
  async verifyObligation(@Req() request: AuthRequest, @Param('id') id: string, @Param('obligationId') obligationId: string) {
    this.require(request, ['LEGAL']); await this.contract(request, id);
    return prisma.$transaction(async tx => { const current = await tx.procurementRecord.findUnique({ where: { id } }); if (!current || current.status !== 'ACTIVE') throw new ConflictException('Active contract required'); const item = await tx.contractObligation.findFirst({ where: { id: obligationId, contractId: id, status: 'SUBMITTED' } }); if (!item) throw new ConflictException('Submitted obligation not found'); const updated = await tx.contractObligation.update({ where: { id: item.id, status: 'SUBMITTED' }, data: { status: 'COMPLETED', completedAt: new Date() } }); await tx.auditLog.create({ data: { actorId: request.profile.id, action: 'VERIFY_OBLIGATION', entity: 'contractObligation', entityId: item.id } }); return updated; }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  @Post(':id/addenda')
  async addendum(@Req() request: AuthRequest, @Param('id') id: string, @Body() body: unknown) {
    this.require(request, ['LEGAL']); const contract = await this.contract(request, id);
    if (contract.status !== 'ACTIVE') throw new ConflictException('Active contract required');
    const parsed = addendumInput.safeParse(body); if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    if (parsed.data.newDueAt && contract.startsAt && parsed.data.newDueAt <= contract.startsAt) throw new BadRequestException('End date must follow start date');
    if (Number(contract.amount ?? 0) + parsed.data.deltaAmount < 0) throw new BadRequestException('Contract value cannot become negative');
    return prisma.$transaction(async tx => { const current = await tx.procurementRecord.findUnique({ where: { id } }); if (!current || current.status !== 'ACTIVE' || (parsed.data.newDueAt && current.startsAt && parsed.data.newDueAt <= current.startsAt) || Number(current.amount ?? 0) + parsed.data.deltaAmount < 0) throw new ConflictException('Active contract with valid value and dates required'); const item = await tx.contractAddendum.create({ data: { contractId: id, number: `ADD-${new Date().getFullYear()}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`, ...parsed.data } }); await tx.auditLog.create({ data: { actorId: request.profile.id, action: 'SUBMIT_ADDENDUM', entity: 'contractAddendum', entityId: item.id } }); return item; }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  @Post(':id/addenda/:addendumId/decision')
  async decideAddendum(@Req() request: AuthRequest, @Param('id') id: string, @Param('addendumId') addendumId: string, @Body() body: unknown) {
    this.require(request, ['PROCUREMENT_MANAGER']); await this.contract(request, id);
    const parsed = z.object({ decision: z.enum(['APPROVED', 'REJECTED']), note: z.string().trim().min(3).max(2000) }).safeParse(body); if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return prisma.$transaction(async tx => {
      const item = await tx.contractAddendum.findFirst({ where: { id: addendumId, contractId: id, status: 'SUBMITTED' } });
      if (!item) throw new ConflictException('Submitted addendum not found');
      const contract = await tx.procurementRecord.findUnique({ where: { id } });
      if (!contract || contract.type !== 'contracts' || contract.status !== 'ACTIVE') throw new ConflictException('Active contract required');
      if (parsed.data.decision === 'APPROVED') {
        if (Number(contract.amount ?? 0) + Number(item.deltaAmount) < 0) throw new ConflictException('Addendum would make contract value negative');
        if (item.newDueAt) {
          const latest = await Promise.all([
            tx.contractMilestone.findFirst({ where: { contractId: id }, orderBy: { dueAt: 'desc' }, select: { dueAt: true } }),
            tx.contractObligation.findFirst({ where: { contractId: id }, orderBy: { dueAt: 'desc' }, select: { dueAt: true } }),
          ]);
          if ((contract.startsAt && item.newDueAt <= contract.startsAt) || latest.some(entry => entry && item.newDueAt! < entry.dueAt))
            throw new ConflictException('New end date must follow the start and all milestones or obligations');
        }
      }
      const updated = await tx.contractAddendum.update({ where: { id: item.id }, data: { status: parsed.data.decision, note: parsed.data.note, approvedById: parsed.data.decision === 'APPROVED' ? request.profile.id : null, approvedAt: parsed.data.decision === 'APPROVED' ? new Date() : null } });
      if (parsed.data.decision === 'APPROVED') await tx.procurementRecord.update({ where: { id }, data: { amount: { increment: item.deltaAmount }, ...(item.newDueAt ? { dueAt: item.newDueAt } : {}) } });
      await tx.auditLog.create({ data: { actorId: request.profile.id, action: `ADDENDUM_${parsed.data.decision}`, entity: 'contractAddendum', entityId: item.id, after: { note: parsed.data.note } } });
      return updated;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  @Post(':id/terminate')
  async terminate(@Req() request: AuthRequest, @Param('id') id: string, @Body() body: unknown) {
    this.require(request, ['PROCUREMENT_MANAGER']); const contract = await this.contract(request, id);
    if (contract.status !== 'ACTIVE') throw new ConflictException('Active contract required');
    const parsed = z.object({ reason: z.string().trim().min(5).max(2000) }).safeParse(body); if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return prisma.$transaction(async tx => { const current = await tx.procurementRecord.findFirst({ where: { id, type: 'contracts', status: 'ACTIVE' } }); if (!current) throw new ConflictException('Active contract required'); const updated = await tx.procurementRecord.update({ where: { id, type: 'contracts', status: 'ACTIVE' }, data: { status: 'CANCELLED', closedAt: new Date() } }); await tx.auditLog.create({ data: { actorId: request.profile.id, action: 'TERMINATE_CONTRACT', entity: 'contracts', entityId: id, after: { reason: parsed.data.reason } } }); return updated; }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  @Post(':id/renew')
  async renew(@Req() request: AuthRequest, @Param('id') id: string, @Body() body: unknown) {
    this.require(request, ['LEGAL']);
    const contract = await this.contract(request, id);
    if (!['ACTIVE', 'EXPIRED'].includes(contract.status)) throw new ConflictException('Active or expired contract required');
    const parsed = dateRange.and(z.object({ title: z.string().trim().min(3).max(200), description: z.string().trim().max(10000).optional() })).safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    if (parsed.data.startsAt <= (contract.dueAt ?? new Date(0))) throw new BadRequestException('Renewal must start after the current contract end date');
    return prisma.$transaction(async tx => {
      const current = await tx.procurementRecord.findUnique({ where: { id } });
      if (!current || !['ACTIVE', 'EXPIRED'].includes(current.status) || !current.dueAt || parsed.data.startsAt <= current.dueAt)
        throw new ConflictException('Renewal requires an active or expired contract and a later start date');
      const existing = await tx.procurementRecord.findFirst({ where: { parentId: id, type: 'contracts', status: { in: ['DRAFT', 'APPROVED', 'ACTIVE'] } }, select: { id: true } });
      if (existing) throw new ConflictException('An active renewal already exists for this contract');
      const renewed = await tx.procurementRecord.create({ data: { number: `CTR-${new Date().getFullYear()}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`, type: 'contracts', title: parsed.data.title, description: parsed.data.description, ownerId: request.profile.id, parentId: current.id, vendorId: current.vendorId, divisionId: current.divisionId, categoryId: current.categoryId, budgetId: current.budgetId, amount: current.amount, startsAt: parsed.data.startsAt, dueAt: parsed.data.dueAt, data: { renewalOf: current.id } } });
      await tx.auditLog.create({ data: { actorId: request.profile.id, action: 'RENEW_CONTRACT', entity: 'contracts', entityId: renewed.id, after: { renewedFrom: contract.id, startsAt: parsed.data.startsAt.toISOString(), dueAt: parsed.data.dueAt.toISOString() } } });
      return renewed;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }
}
