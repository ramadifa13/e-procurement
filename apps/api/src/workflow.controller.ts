import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  Param,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Prisma, prisma } from '@eproc/database';
import { z } from 'zod';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import type { Response } from 'express';
import { AuthGuard, AuthRequest } from './auth.guard';
import { can, ModuleName, modules } from './permissions';
import { RecordsService } from './records.service';
import { calculateBidRanking, calculateOrderTotal } from './workflow.math';
import { eligibleVendorWhere } from './vendor-eligibility';

@ApiTags('workflow')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller('workflow')
export class WorkflowController {
  constructor(private readonly records: RecordsService) {}

  private module(value: string): ModuleName {
    if (!(value in modules)) throw new BadRequestException('Unknown module');
    return value as ModuleName;
  }

  @Get(':module/:id/messages')
  async messages(
    @Req() request: AuthRequest,
    @Param('module') raw: string,
    @Param('id') id: string
  ) {
    const module = this.module(raw);
    if (!['rfqs', 'tenders'].includes(module))
      throw new BadRequestException('Messages are only available for sourcing');
    const record = await this.records.get(request.profile, module, id);
    if (request.profile.role === 'VENDOR') {
      if (!request.profile.vendorId) throw new ForbiddenException();
      const visible =
        record.status && ['PUBLISHED', 'OPEN', 'CLOSED', 'AWARDED'].includes(record.status);
      const invited = record.invitations?.some(
        (item) => item.vendorId === request.profile.vendorId
      );
      const openTender =
        module === 'tenders' && (record.data as Record<string, unknown>)?.mode === 'OPEN';
      if (!visible || (!invited && !openTender)) throw new ForbiddenException();
      return prisma.sourcingMessage.findMany({
        where: { recordId: id, OR: [{ vendorId: request.profile.vendorId }, { vendorId: null }] },
        include: { author: { select: { name: true, role: true } } },
        orderBy: { createdAt: 'asc' },
      });
    }
    if (!can(request.profile.role, module, 'write')) throw new ForbiddenException();
    return prisma.sourcingMessage.findMany({
      where: { recordId: id },
      include: {
        author: { select: { name: true, role: true } },
        vendor: { select: { name: true } },
      },
      orderBy: { createdAt: 'asc' },
    });
  }

  @Post(':module/:id/messages')
  async message(
    @Req() request: AuthRequest,
    @Param('module') raw: string,
    @Param('id') id: string,
    @Body() body: unknown
  ) {
    const module = this.module(raw);
    if (!['rfqs', 'tenders'].includes(module))
      throw new BadRequestException('Messages are only available for sourcing');
    const parsed = z
      .object({
        body: z.string().trim().min(3).max(5000),
        kind: z.enum(['CLARIFICATION', 'NEGOTIATION']).default('CLARIFICATION'),
        vendorId: z.string().uuid().nullable().optional(),
        replyToId: z.string().uuid().nullable().optional(),
      })
      .safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    const record = await this.records.get(request.profile, module, id);
    if (!['PUBLISHED', 'OPEN', 'CLOSED', 'AWARDED'].includes(record.status))
      throw new ConflictException('Sourcing messages are unavailable in this status');
    let vendorId = parsed.data.vendorId ?? null;
    if (request.profile.role === 'VENDOR') {
      if (!request.profile.vendorId) throw new ForbiddenException();
      const invited = record.invitations?.some(
        (item) => item.vendorId === request.profile.vendorId
      );
      const openTender =
        module === 'tenders' && (record.data as Record<string, unknown>)?.mode === 'OPEN';
      if (!invited && !openTender) throw new ForbiddenException();
      vendorId = request.profile.vendorId;
    } else {
      if (!can(request.profile.role, module, 'write')) throw new ForbiddenException();
      if (vendorId && !record.invitations?.some((item) => item.vendorId === vendorId))
        throw new BadRequestException('Vendor is not invited to this sourcing event');
    }
    const created = await prisma.$transaction(async (tx) => {
      const current = await tx.procurementRecord.findUnique({ where: { id }, select: { status: true, data: true } });
      if (!current || !['PUBLISHED', 'OPEN', 'CLOSED', 'AWARDED'].includes(current.status)) throw new ConflictException('Sourcing messages are unavailable in this status');
      if (request.profile.role === 'VENDOR') {
        if (!request.profile.vendorId) throw new ForbiddenException();
      const invited = await tx.opportunityInvitation.findUnique({ where: { recordId_vendorId: { recordId: id, vendorId: request.profile.vendorId } } });
        const mode = current.data && typeof current.data === 'object' && !Array.isArray(current.data) ? (current.data as Record<string, unknown>).mode : undefined;
        if (!invited && !(module === 'tenders' && mode === 'OPEN')) throw new ForbiddenException();
        vendorId = request.profile.vendorId;
      } else if (!can(request.profile.role, module, 'write')) throw new ForbiddenException();
      if (vendorId && !(await tx.opportunityInvitation.findUnique({ where: { recordId_vendorId: { recordId: id, vendorId } } }))) {
        const mode = current.data && typeof current.data === 'object' && !Array.isArray(current.data) ? (current.data as Record<string, unknown>).mode : undefined;
        if (request.profile.role !== 'VENDOR' || module !== 'tenders' || mode !== 'OPEN') throw new BadRequestException('Vendor is not invited to this sourcing event');
        vendorId = null;
      }
      if (parsed.data.replyToId && !(await tx.sourcingMessage.findFirst({ where: { id: parsed.data.replyToId, recordId: id, ...(vendorId ? { OR: [{ vendorId }, { vendorId: null }] } : { vendorId: null }) }, select: { id: true } }))) throw new BadRequestException('Reply target is not part of this thread');
      const item = await tx.sourcingMessage.create({
        data: {
          recordId: id,
          vendorId,
          authorId: request.profile.id,
          kind: parsed.data.kind,
          body: parsed.data.body,
          replyToId: parsed.data.replyToId ?? null,
        },
      });
      await tx.auditLog.create({
        data: {
          actorId: request.profile.id,
          action: 'SOURCING_MESSAGE',
          entity: module,
          entityId: id,
          after: { messageId: item.id, kind: item.kind, vendorId },
        },
      });
      return item;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return created;
  }

  @Get('tenders/:id/minutes')
  async tenderMinutes(@Req() request: AuthRequest, @Param('id') id: string) {
    const tender = await this.records.get(request.profile, 'tenders', id);
    const publicStatus = ['PUBLISHED', 'OPEN', 'CLOSED', 'AWARDED'].includes(tender.status);
    if (request.profile.role === 'VENDOR') {
      if (!publicStatus) throw new ForbiddenException();
      const invited = tender.invitations?.some(item => item.vendorId === request.profile.vendorId);
      const openTender = (tender.data as Record<string, unknown>)?.mode === 'OPEN';
      if (!invited && !openTender) throw new ForbiddenException();
    } else if (!can(request.profile.role, 'tenders', 'read')) throw new ForbiddenException();
    return prisma.sourcingMessage.findMany({ where: { recordId: id, kind: { in: ['MINUTES', 'AANWIJZING'] }, vendorId: null }, include: { author: { select: { name: true, role: true } } }, orderBy: { createdAt: 'asc' } });
  }

  @Post('tenders/:id/minutes')
  async createTenderMinutes(@Req() request: AuthRequest, @Param('id') id: string, @Body() body: unknown) {
    if (!['SUPER_ADMIN', 'PROCUREMENT_OFFICER', 'TENDER_COMMITTEE'].includes(request.profile.role)) throw new ForbiddenException();
    const parsed = z.object({ kind: z.enum(['MINUTES', 'AANWIJZING']).default('MINUTES'), body: z.string().trim().min(10).max(20000), meetingAt: z.coerce.date().optional(), location: z.string().trim().max(300).optional(), attendees: z.array(z.string().trim().min(2).max(200)).max(200).default([]), replyToId: z.string().uuid().nullable().optional() }).safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    const tender = await this.records.get(request.profile, 'tenders', id);
    if (!['PUBLISHED', 'OPEN', 'CLOSED', 'AWARDED'].includes(tender.status)) throw new ConflictException('Minutes require a published tender');
    if (parsed.data.kind === 'AANWIJZING' && (!tender.dueAt || tender.dueAt <= new Date() || !parsed.data.meetingAt || parsed.data.meetingAt > tender.dueAt)) throw new BadRequestException('Aanwijzing requires a meeting time before bidding closes');
    const item = await prisma.$transaction(async tx => {
      const current = await tx.procurementRecord.findUnique({ where: { id }, select: { type: true, status: true, dueAt: true } });
      if (!current || current.type !== 'tenders' || !['PUBLISHED', 'OPEN', 'CLOSED', 'AWARDED'].includes(current.status)) throw new ConflictException('Minutes require a published tender');
      if (parsed.data.kind === 'AANWIJZING' && (!current.dueAt || current.dueAt <= new Date() || !parsed.data.meetingAt || parsed.data.meetingAt > current.dueAt)) throw new BadRequestException('Aanwijzing requires a meeting time before bidding closes');
      if (parsed.data.replyToId && !(await tx.sourcingMessage.findFirst({ where: { id: parsed.data.replyToId, recordId: id, vendorId: null, kind: parsed.data.kind }, select: { id: true } }))) throw new BadRequestException('Reply target must be public minutes from this tender');
      const minutes = await tx.sourcingMessage.create({ data: { recordId: id, authorId: request.profile.id, kind: parsed.data.kind, body: parsed.data.body, meetingAt: parsed.data.meetingAt, location: parsed.data.location, attendees: parsed.data.attendees, replyToId: parsed.data.replyToId ?? null } });
      await tx.auditLog.create({ data: { actorId: request.profile.id, action: parsed.data.kind === 'AANWIJZING' ? 'TENDER_AANWIJZING' : 'TENDER_MINUTES', entity: 'tenders', entityId: id, after: { messageId: minutes.id, meetingAt: parsed.data.meetingAt, location: parsed.data.location, attendeeCount: parsed.data.attendees.length } } });
      return minutes;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return item;
  }

  @Post(':module/:id/submit')
  async submit(@Req() request: AuthRequest, @Param('module') raw: string, @Param('id') id: string) {
    const module = this.module(raw);
    if (!['planning', 'requisitions', 'rfqs', 'tenders', 'orders', 'contracts', 'invoices'].includes(module) || !can(request.profile.role, module, 'write')) throw new ForbiddenException();
    const record = await this.records.get(request.profile, module, id);
    if (record.ownerId !== request.profile.id && request.profile.role !== 'SUPER_ADMIN')
      throw new ForbiddenException();
    if (!['DRAFT', 'REVISION_REQUIRED'].includes(record.status))
      throw new ConflictException('Record has already been submitted');
    if (
      module === 'planning' &&
      (!record.budgetId ||
        !record.divisionId ||
        !record.categoryId ||
        !record.amount ||
        !record.dueAt)
    )
      throw new BadRequestException('Plan requires budget, category, estimate and schedule');
    if (
      module === 'requisitions' &&
      (!record.parentId || !record.budgetId || !record.lines.length || !record.amount)
    )
      throw new BadRequestException('Requisition requires approved plan, budget and items');
    if (module === 'orders') {
      if (!record.vendorId || !record.budgetId || !record.dueAt || !record.lines.length)
        throw new BadRequestException('PO requires vendor, budget, delivery date and line items');
      const total = calculateOrderTotal(
        record.lines.map((line) => ({
          quantity: Number(line.quantity),
          unitPrice: Number(line.unitPrice),
          taxRate: Number(line.taxRate),
          discount: Number(line.discount),
        }))
      );
      if (total <= 0 || Math.abs(total - Number(record.amount ?? 0)) > 0.01)
        throw new BadRequestException('PO line total must match order amount');
      const data = record.data as Record<string, unknown>;
      if (typeof data.paymentTerms !== 'string' || !data.paymentTerms.trim())
        throw new BadRequestException('PO payment terms required');
    }
    const amount = Number(record.amount ?? 0);
    return prisma.$transaction(async (tx) => {
      const matchingRules = await tx.approvalRule.findMany({
        where: {
          recordType: module,
          active: true,
          OR: [{ divisionId: record.divisionId }, { divisionId: null }],
          minAmount: { lte: amount },
          AND: [{ OR: [{ maxAmount: null }, { maxAmount: { gte: amount } }] }],
        },
        orderBy: { step: 'asc' },
      });
      const rules = matchingRules.filter(rule =>
        rule.divisionId === record.divisionId ||
        !matchingRules.some(specific => specific.step === rule.step && specific.divisionId === record.divisionId)
      );
      if (['planning', 'requisitions', 'rfqs', 'tenders', 'orders', 'contracts', 'invoices'].includes(module) && !rules.length)
        throw new ConflictException('Configure approval rules before submitting');
      const approverRoles = [...new Set(rules.map(rule => rule.role))];
      const activeApprovers = approverRoles.length ? await tx.userProfile.findMany({ where: { role: { in: approverRoles }, active: true }, select: { id: true, role: true } }) : [];
      const missingApproverRole = approverRoles.find(role => !activeApprovers.some(user => user.role === role));
      if (missingApproverRole) throw new ConflictException(`No active approver is available for ${missingApproverRole}`);
      const updated = await tx.procurementRecord.update({
        where: { id, status: record.status, updatedAt: record.updatedAt },
        data: { status: rules.length ? 'IN_REVIEW' : 'SUBMITTED' },
      });
      if (record.status === 'REVISION_REQUIRED')
        await tx.approval.deleteMany({ where: { recordId: id } });
      if (rules.length)
        await tx.approval.createMany({
          data: rules.map((rule) => ({ recordId: id, step: rule.step, role: rule.role })),
        });
      if (rules.length) {
        const first = await tx.approval.findFirst({ where: { recordId: id, status: 'IN_REVIEW' }, orderBy: [{ step: 'asc' }, { id: 'asc' }] });
        const recipients = first ? activeApprovers.filter(user => user.role === first.role) : [];
        if (recipients.length) await tx.notification.createMany({ data: recipients.map(user => ({
          userId: user.id, title: 'Approval requested', message: `${record.number}: ${record.title}`,
        })) });
      }
      await tx.auditLog.create({
        data: {
          actorId: request.profile.id,
          action: 'SUBMIT',
          entity: module,
          entityId: id,
          after: { status: updated.status },
        },
      });
      return updated;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  @Post(':module/:id/approval')
  async decide(
    @Req() request: AuthRequest,
    @Param('module') raw: string,
    @Param('id') id: string,
    @Body() body: unknown
  ) {
    const module = this.module(raw);
    if (!['planning', 'requisitions', 'rfqs', 'tenders', 'evaluations', 'orders', 'contracts', 'invoices'].includes(module) || !can(request.profile.role, module, 'read')) throw new ForbiddenException();
    const result = z
      .object({
        decision: z.enum(['APPROVED', 'REJECTED', 'REVISION_REQUIRED']),
        note: z.string().trim().min(1).max(2000),
      })
      .safeParse(body);
    if (!result.success) throw new BadRequestException(result.error.flatten());
    const record = await this.records.get(request.profile, module, id);
    if (record.status !== 'IN_REVIEW')
      throw new ConflictException('Record is not awaiting approval');
    const { decision, note } = result.data;
    return prisma.$transaction(
      async (tx) => {
        const currentRecord = await tx.procurementRecord.findFirst({
          where: { id, type: module, status: 'IN_REVIEW' },
          select: { id: true, number: true, title: true, ownerId: true, status: true, budgetId: true, parentId: true, amount: true },
        });
        if (!currentRecord) throw new ConflictException('Record is no longer awaiting approval');
        const pending = await tx.approval.findFirst({
          where: { recordId: id, status: 'IN_REVIEW' },
          orderBy: [{ step: 'asc' }, { id: 'asc' }],
        });
        if (!pending) throw new ConflictException('No pending approval');
        if (
          request.profile.role !== 'SUPER_ADMIN' &&
          (pending.delegatedToId ? pending.delegatedToId !== request.profile.id : pending.role !== request.profile.role)
        ) throw new ForbiddenException();
        await tx.approval.update({
          where: { id: pending.id, status: 'IN_REVIEW' },
          data: { status: decision, note, approverId: request.profile.id, actedAt: new Date() },
        });
        const remaining = await tx.approval.count({ where: { recordId: id, status: 'IN_REVIEW' } });
        const status = decision === 'APPROVED' ? (remaining ? 'IN_REVIEW' : 'APPROVED') : decision;
        if (status === 'APPROVED' && module === 'contracts') {
          const [totalDocuments, unverifiedDocuments] = await Promise.all([
            tx.document.count({ where: { recordId: id } }),
            tx.document.count({ where: { recordId: id, verifiedAt: null } }),
          ]);
          if (!totalDocuments || unverifiedDocuments) throw new ConflictException('All contract documents must be verified before final approval');
        }
        if (status === 'APPROVED' && module === 'requisitions') {
          if (!currentRecord.budgetId || !currentRecord.parentId || !currentRecord.amount)
            throw new ConflictException('Requisition is missing plan or budget');
          const [budget, plan, approved] = await Promise.all([
            tx.budget.findUnique({ where: { id: currentRecord.budgetId } }),
            tx.procurementRecord.findUnique({ where: { id: currentRecord.parentId } }),
            tx.procurementRecord.aggregate({
              where: { type: 'requisitions', parentId: currentRecord.parentId, status: 'APPROVED' },
              _sum: { amount: true },
            }),
          ]);
          if (
            !budget ||
            !plan ||
            plan.status !== 'APPROVED' ||
            Number(approved._sum.amount ?? 0) + Number(currentRecord.amount) >
              Number(plan.amount ?? 0) + 0.01
          )
            throw new ConflictException('Requisition exceeds approved plan');
          if (
            Number(budget.committed) + Number(budget.spent) + Number(currentRecord.amount) >
            Number(budget.allocation) + 0.01
          )
            throw new ConflictException('Insufficient budget allocation');
          await tx.budget.update({
            where: { id: budget.id },
            data: { committed: { increment: currentRecord.amount } },
          });
        }
        const updated = await tx.procurementRecord.update({
          where: { id, type: module, status: 'IN_REVIEW' },
          data: {
            status,
            ...(status === 'APPROVED' && module === 'requisitions'
              ? { reservedAmount: Number(currentRecord.amount) }
              : {}),
          },
        });
        await tx.auditLog.create({
          data: {
            actorId: request.profile.id,
            action: `APPROVAL_${decision}`,
            entity: module,
            entityId: id,
            after: { note, status },
          },
        });
        await tx.notification.create({
          data: {
            userId: currentRecord.ownerId,
            title: `Approval ${decision}`,
            message: `${currentRecord.number}: ${note}`,
          },
        });
        if (decision === 'APPROVED' && remaining) {
          const next = await tx.approval.findFirst({ where: { recordId: id, status: 'IN_REVIEW' }, orderBy: [{ step: 'asc' }, { id: 'asc' }] });
          if (next) {
            const recipients = next.delegatedToId
              ? await tx.userProfile.findMany({ where: { id: next.delegatedToId, role: next.role, active: true }, select: { id: true } })
              : await tx.userProfile.findMany({ where: { role: next.role, active: true }, select: { id: true } });
            if (!recipients.length) throw new ConflictException(`No active approver is available for ${next.role}`);
            await tx.notification.createMany({ data: recipients.map(user => ({
              userId: user.id, title: 'Approval requested', message: `${currentRecord.number}: ${currentRecord.title}`,
            })) });
          }
        }
        return updated;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
    );
  }

  @Post(':module/:id/delegate')
  async delegate(
    @Req() request: AuthRequest,
    @Param('module') raw: string,
    @Param('id') id: string,
    @Body() body: unknown
  ) {
    const module = this.module(raw);
    if (!['planning', 'requisitions', 'rfqs', 'tenders', 'evaluations', 'orders', 'contracts', 'invoices'].includes(module) || !can(request.profile.role, module, 'write')) throw new ForbiddenException();
    const result = z.object({ userId: z.string().uuid() }).safeParse(body);
    if (!result.success) throw new BadRequestException(result.error.flatten());
    const record = await this.records.get(request.profile, module, id);
    const pending = record.approvals
      .filter((a) => a.status === 'IN_REVIEW')
      .sort((a, b) => a.step - b.step || a.id.localeCompare(b.id))[0];
    if (
      !pending ||
      (request.profile.role !== 'SUPER_ADMIN' && (pending.delegatedToId ? pending.delegatedToId !== request.profile.id : pending.role !== request.profile.role))
    )
      throw new ForbiddenException();
    const delegate = await prisma.userProfile.findUnique({ where: { id: result.data.userId } });
    if (!delegate?.active || delegate.role !== pending.role)
      throw new BadRequestException('Delegate must have the required role');
    return prisma.$transaction(async tx => {
      const current = await tx.procurementRecord.findUnique({ where: { id }, select: { type: true, status: true, number: true, title: true } });
      if (!current || current.type !== module || current.status !== 'IN_REVIEW') throw new ConflictException('Record is no longer awaiting approval');
      const livePending = await tx.approval.findFirst({ where: { recordId: id, status: 'IN_REVIEW' }, orderBy: [{ step: 'asc' }, { id: 'asc' }] });
      if (!livePending || livePending.id !== pending.id || (request.profile.role !== 'SUPER_ADMIN' && (livePending.delegatedToId ? livePending.delegatedToId !== request.profile.id : livePending.role !== request.profile.role))) throw new ConflictException('Approval assignment changed');
      const liveDelegate = await tx.userProfile.findFirst({ where: { id: delegate.id, role: livePending.role, active: true }, select: { id: true } });
      if (!liveDelegate) throw new ConflictException('Delegate is no longer active in the required role');
      const updated = await tx.approval.update({ where: { id: livePending.id, status: 'IN_REVIEW' }, data: { delegatedToId: liveDelegate.id } });
      await tx.auditLog.create({ data: {
        actorId: request.profile.id, action: 'DELEGATE_APPROVAL', entity: module, entityId: id,
        before: { delegatedToId: livePending.delegatedToId },
        after: { approvalId: livePending.id, delegatedToId: liveDelegate.id, step: livePending.step },
      } });
      await tx.notification.create({ data: {
        userId: liveDelegate.id, title: 'Approval delegated to you', message: `${current.number}: ${current.title}`,
      } });
      return updated;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  @Post(':module/:id/publish')
  async publish(
    @Req() request: AuthRequest,
    @Param('module') raw: string,
    @Param('id') id: string
  ) {
    const module = this.module(raw);
    if (!['rfqs', 'tenders'].includes(module) || !can(request.profile.role, module, 'write')) throw new ForbiddenException();
    const record = await this.records.get(request.profile, module, id);
    if (
      !['APPROVED', 'SUBMITTED'].includes(record.status) ||
      !record.dueAt ||
      record.dueAt <= new Date()
    )
      throw new ConflictException('Approved opportunity with a future deadline required');
    return prisma.$transaction(async (tx) => {
      const current = await tx.procurementRecord.findUnique({ where: { id }, select: { type: true, status: true, dueAt: true, data: true, title: true, number: true, updatedAt: true } });
      if (!current || current.type !== module || !['APPROVED', 'SUBMITTED'].includes(current.status) || !current.dueAt || current.dueAt <= new Date()) throw new ConflictException('Approved opportunity with a future deadline required');
      if (module === 'tenders' && !(await tx.document.count({ where: { recordId: id } }))) throw new ConflictException('Upload tender documents before publication');
      const currentData = current.data && typeof current.data === 'object' && !Array.isArray(current.data) ? current.data : {};
      const updated = await tx.procurementRecord.update({
        where: { id, type: module, status: current.status, updatedAt: current.updatedAt },
        data: { status: 'PUBLISHED', data: { ...currentData, publishedAt: new Date().toISOString() } as Prisma.InputJsonValue },
      });
      const invitations = await tx.opportunityInvitation.findMany({
        where: { recordId: id },
        select: { vendorId: true },
      });
      const recipients = await tx.userProfile.findMany({
        where: { vendorId: { in: invitations.map((item) => item.vendorId) }, active: true },
        select: { id: true },
      });
      if (recipients.length)
        await tx.notification.createMany({
          data: recipients.map((user) => ({
            userId: user.id,
            title: 'Procurement invitation',
            message: `${current.number}: ${current.title}`,
          })),
        });
      await tx.auditLog.create({
        data: {
          actorId: request.profile.id,
          action: 'PUBLISH_OPPORTUNITY',
          entity: module,
          entityId: id,
        },
      });
      return updated;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  @Post('tenders/:id/register')
  async registerTender(@Req() request: AuthRequest, @Param('id') id: string) {
    if (request.profile.role !== 'VENDOR' || !request.profile.vendorId)
      throw new ForbiddenException();
    const tender = await this.records.get(request.profile, 'tenders', id);
    if (
      !['PUBLISHED', 'OPEN'].includes(tender.status) ||
      !tender.dueAt ||
      tender.dueAt <= new Date()
    )
      throw new ConflictException('Tender registration is closed');
    if (tender.startsAt && tender.startsAt > new Date())
      throw new ConflictException('Tender registration has not opened yet');
    const vendor = tender.categoryId
      ? await prisma.vendor.findFirst({
          where: { id: request.profile.vendorId, ...eligibleVendorWhere(tender.categoryId) },
        })
      : null;
    if (!vendor)
      throw new ForbiddenException(
        'Approved vendor with current documents in tender category required'
      );
    return prisma.$transaction(async (tx) => {
      const current = await tx.procurementRecord.findUnique({ where: { id }, select: { status: true, startsAt: true, dueAt: true, categoryId: true, data: true } });
      const now = new Date();
      if (!current || !['PUBLISHED', 'OPEN'].includes(current.status) || !current.dueAt || current.dueAt <= now || (current.startsAt && current.startsAt > now))
        throw new ConflictException('Tender registration is closed');
      if (!current.categoryId || !(await tx.vendor.findFirst({ where: { id: vendor.id, ...eligibleVendorWhere(current.categoryId, now) }, select: { id: true } })))
        throw new ForbiddenException('Approved vendor with current documents in tender category required');
      const mode = current.data && typeof current.data === 'object' && !Array.isArray(current.data) ? (current.data as Record<string, unknown>).mode : undefined;
      if (mode !== 'OPEN' && !(await tx.opportunityInvitation.findUnique({ where: { recordId_vendorId: { recordId: id, vendorId: vendor.id } }, select: { id: true } })))
        throw new ForbiddenException('Restricted tender invitation required');
      const invitation = await tx.opportunityInvitation.upsert({
        where: { recordId_vendorId: { recordId: id, vendorId: vendor.id } },
        create: {
          recordId: id,
          vendorId: vendor.id,
          status: 'REGISTERED',
          registeredAt: new Date(),
        },
        update: { status: 'REGISTERED', registeredAt: new Date() },
      });
      await tx.auditLog.create({
        data: {
          actorId: request.profile.id,
          action: 'REGISTER_TENDER',
          entity: 'tenders',
          entityId: id,
          after: { vendorId: vendor.id },
        },
      });
      return invitation;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  @Post(':module/:id/bids')
  async bid(
    @Req() request: AuthRequest,
    @Param('module') raw: string,
    @Param('id') id: string,
    @Body() body: unknown
  ) {
    const module = this.module(raw);
    if (
      !['rfqs', 'tenders'].includes(module) ||
      request.profile.role !== 'VENDOR' ||
      !request.profile.vendorId
    )
      throw new ForbiddenException();
    const result = z
      .object({ amount: z.coerce.number().positive() })
      .safeParse(body);
    if (!result.success) throw new BadRequestException(result.error.flatten());
    const record = await this.records.get(request.profile, module, id);
    const vendor = record.categoryId
      ? await prisma.vendor.findFirst({
          where: { id: request.profile.vendorId, ...eligibleVendorWhere(record.categoryId) },
        })
      : null;
    if (!vendor)
      throw new ForbiddenException('Vendor approval, category, and current documents required');
    if (
      !['PUBLISHED', 'OPEN'].includes(record.status) ||
      !record.dueAt ||
      record.dueAt <= new Date()
    )
      throw new ConflictException('Bidding is closed');
    if (module === 'tenders' && record.startsAt && record.startsAt > new Date())
      throw new ConflictException('Tender bidding has not opened yet');
    if (
      !record.invitations.some(
        (item) => item.vendorId === vendor.id && (module === 'rfqs' || item.status === 'REGISTERED')
      )
    )
      throw new ForbiddenException(
        module === 'tenders' ? 'Register for the tender before bidding' : 'RFQ invitation required'
      );
    try {
      return await prisma.$transaction(async tx => {
        const current = await tx.procurementRecord.findUnique({ where: { id }, select: { status: true, startsAt: true, dueAt: true, categoryId: true } });
        const now = new Date();
        if (!current || !['PUBLISHED', 'OPEN'].includes(current.status) || !current.dueAt || current.dueAt <= now || (module === 'tenders' && current.startsAt && current.startsAt > now))
          throw new ConflictException('Bidding is closed');
        if (!current.categoryId || !(await tx.vendor.findFirst({ where: { id: vendor.id, ...eligibleVendorWhere(current.categoryId, now) }, select: { id: true } })))
          throw new ForbiddenException('Vendor approval, category, and current documents required');
        const invitation = await tx.opportunityInvitation.findUnique({ where: { recordId_vendorId: { recordId: id, vendorId: vendor.id } } });
        if (!invitation || (module === 'tenders' && invitation.status !== 'REGISTERED')) throw new ForbiddenException('Register or accept the invitation before bidding');
        const bid = await tx.bid.create({ data: { recordId: id, vendorId: vendor.id, amount: result.data.amount } });
        await tx.auditLog.create({ data: { actorId: request.profile.id, action: 'SUBMIT_BID', entity: module, entityId: id, after: { bidId: bid.id, vendorId: vendor.id } } });
        return bid;
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')
        throw new ConflictException('Bid already submitted');
      throw error;
    }
  }

  @Get(':module/:id/bids')
  async bids(@Req() request: AuthRequest, @Param('module') raw: string, @Param('id') id: string) {
    const module = this.module(raw);
    if (!['rfqs', 'tenders'].includes(module)) throw new BadRequestException();
    const record = await this.records.get(request.profile, module, id);
    if (request.profile.role === 'VENDOR')
      return prisma.bid.findMany({
        where: {
          recordId: id,
          vendorId: request.profile.vendorId ?? '00000000-0000-0000-0000-000000000000',
        },
      });
    if (!can(request.profile.role, module, 'write')) throw new ForbiddenException();
    if (record.dueAt && record.dueAt > new Date())
      throw new ForbiddenException('Bids remain sealed until deadline');
    return prisma.bid.findMany({
      where: { recordId: id },
      include: { vendor: true },
      orderBy: { amount: 'asc' },
    });
  }

  @Post(':module/:id/evaluate')
  async evaluate(
    @Req() request: AuthRequest,
    @Param('module') raw: string,
    @Param('id') id: string,
    @Body() body: unknown
  ) {
    const module = this.module(raw);
    if (!['rfqs', 'tenders'].includes(module) || !can(request.profile.role, module, 'write'))
      throw new ForbiddenException();
    const parsed = z
      .object({
        minutes: z.string().trim().min(10).max(10000),
        weights: z.object({
          administrative: z.number().min(0).max(100),
          technical: z.number().min(0).max(100),
          price: z.number().min(0).max(100),
        }),
        scores: z
          .array(
            z.object({
              bidId: z.string().uuid(),
              administrative: z.number().min(0).max(100),
              technical: z.number().min(0).max(100),
            })
          )
          .min(1),
      })
      .safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    const { weights, scores } = parsed.data;
    if (Math.abs(weights.administrative + weights.technical + weights.price - 100) > 0.0001)
      throw new BadRequestException('Weights must total 100');
    const source = await this.records.get(request.profile, module, id);
    if (
      !source.dueAt ||
      source.dueAt > new Date() ||
      !['PUBLISHED', 'OPEN', 'CLOSED'].includes(source.status)
    )
      throw new ConflictException('Evaluation starts after bidding closes');
    return prisma.$transaction(async (tx) => {
      const current = await tx.procurementRecord.findUnique({ where: { id }, select: { status: true, dueAt: true, updatedAt: true } });
      if (!current?.dueAt || current.dueAt > new Date() || !['PUBLISHED', 'OPEN', 'CLOSED'].includes(current.status) || current.updatedAt.getTime() !== source.updatedAt.getTime())
        throw new ConflictException('Evaluation starts after bidding closes');
      if (await tx.procurementRecord.count({ where: { type: 'evaluations', parentId: id, status: { not: 'CANCELLED' } } }))
        throw new ConflictException('An evaluation already exists');
      const bids = await tx.bid.findMany({ where: { recordId: id } });
      if (!bids.length || bids.length !== scores.length || new Set(scores.map(score => score.bidId)).size !== bids.length || bids.some(bid => !scores.some(score => score.bidId === bid.id)))
        throw new BadRequestException('Score every bid exactly once');
      const matchingRules = await tx.approvalRule.findMany({
        where: {
          recordType: 'evaluations', active: true,
          OR: [{ divisionId: source.divisionId }, { divisionId: null }],
          minAmount: { lte: source.amount ?? 0 },
          AND: [{ OR: [{ maxAmount: null }, { maxAmount: { gte: source.amount ?? 0 } }] }],
        },
        orderBy: { step: 'asc' },
      });
      const rules = matchingRules.filter(rule => rule.divisionId === source.divisionId || !matchingRules.some(specific => specific.step === rule.step && specific.divisionId === source.divisionId));
      if (!rules.length) throw new ConflictException('Configure evaluation approval rules first');
      const approverRoles = [...new Set(rules.map(rule => rule.role))];
      const activeApprovers = await tx.userProfile.findMany({ where: { role: { in: approverRoles }, active: true }, select: { id: true, role: true } });
      const missingApproverRole = approverRoles.find(role => !activeApprovers.some(user => user.role === role));
      if (missingApproverRole) throw new ConflictException(`No active approver is available for ${missingApproverRole}`);
      const ranking = calculateBidRanking(bids.map(bid => ({ id: bid.id, vendorId: bid.vendorId, amount: Number(bid.amount) })), scores, weights);
      for (const item of ranking)
        await tx.bid.update({
          where: { id: item.bidId },
          data: {
            adminScore: item.administrative,
            technicalScore: item.technical,
            priceScore: item.price,
          },
        });
      const evaluation = await tx.procurementRecord.create({
        data: {
          number: `EVAL-${new Date().getFullYear()}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
          type: 'evaluations',
          title: `Evaluation: ${source.title}`,
          ownerId: request.profile.id,
          parentId: id,
          vendorId: ranking[0].vendorId,
          amount: ranking[0].amount,
          divisionId: source.divisionId,
          categoryId: source.categoryId,
          status: 'IN_REVIEW',
          data: { weights, ranking, recommendedBidId: ranking[0].bidId, minutes: parsed.data.minutes },
          approvals: { create: rules.map((rule) => ({ step: rule.step, role: rule.role })) },
        },
      });
      const firstRule = rules[0];
      if (firstRule) {
        const recipients = activeApprovers.filter(user => user.role === firstRule.role);
        await tx.notification.createMany({ data: recipients.map(user => ({ userId: user.id, title: 'Evaluation approval requested', message: `${evaluation.number}: ${evaluation.title}` })) });
      }
      await tx.auditLog.create({
        data: {
          actorId: request.profile.id,
          action: 'EVALUATE_BIDS',
          entity: module,
          entityId: id,
          after: { evaluationId: evaluation.id, recommendedBidId: ranking[0].bidId },
        },
      });
      return evaluation;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  @Get(':module/:id/evaluation')
  async evaluation(
    @Req() request: AuthRequest,
    @Param('module') raw: string,
    @Param('id') id: string
  ) {
    const module = this.module(raw);
    if (!['rfqs', 'tenders'].includes(module) || request.profile.role === 'VENDOR')
      throw new ForbiddenException();
    await this.records.get(request.profile, module, id);
    return prisma.procurementRecord.findFirst({
      where: { type: 'evaluations', parentId: id, status: { not: 'CANCELLED' } },
      include: { approvals: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  @Post(':module/:id/award')
  async award(@Req() request: AuthRequest, @Param('module') raw: string, @Param('id') id: string) {
    const module = this.module(raw);
    if (!['rfqs', 'tenders'].includes(module) || !can(request.profile.role, module, 'write'))
      throw new ForbiddenException();
    const source = await this.records.get(request.profile, module, id);
    if (
      !source.dueAt ||
      source.dueAt > new Date() ||
      !['PUBLISHED', 'OPEN', 'CLOSED'].includes(source.status)
    )
      throw new ConflictException('Bidding must be closed');
    return prisma.$transaction(async (tx) => {
      const evaluation = await tx.procurementRecord.findFirst({ where: { type: 'evaluations', parentId: id, status: 'APPROVED' } });
      if (!evaluation?.vendorId) throw new ConflictException('Approved evaluation required');
      if (!source.categoryId || !(await tx.vendor.findFirst({ where: { id: evaluation.vendorId!, ...eligibleVendorWhere(source.categoryId) }, select: { id: true } })))
        throw new ConflictException('Winning vendor is no longer eligible for award');
      const updated = await tx.procurementRecord.update({
        where: { id, status: source.status, updatedAt: source.updatedAt },
        data: { status: 'AWARDED', vendorId: evaluation.vendorId, closedAt: new Date() },
      });
      await tx.auditLog.create({
        data: {
          actorId: request.profile.id,
          action: 'AWARD',
          entity: module,
          entityId: id,
          after: { vendorId: updated.vendorId, evaluationId: evaluation.id },
        },
      });
      const recipients = await tx.userProfile.findMany({
        where: { vendorId: evaluation.vendorId },
      });
      if (recipients.length)
        await tx.notification.createMany({
          data: recipients.map((user) => ({
            userId: user.id,
            title: 'Procurement award',
            message: `${source.number}: Your bid was selected.`,
          })),
        });
      return updated;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  @Post(':module/:id/convert-to-order')
  async convertToOrder(
    @Req() request: AuthRequest,
    @Param('module') raw: string,
    @Param('id') id: string
  ) {
    const module = this.module(raw);
    if (
      !['rfqs', 'tenders'].includes(module) ||
      !['SUPER_ADMIN', 'PROCUREMENT_OFFICER'].includes(request.profile.role)
    )
      throw new ForbiddenException();
    const source = await this.records.get(request.profile, module, id);
    if (source.status !== 'AWARDED' || !source.vendorId)
      throw new ConflictException('Awarded opportunity required');
    const awardedVendorId = source.vendorId;
    return prisma.$transaction(
      async (tx) => {
        const currentSource = await tx.procurementRecord.findUnique({ where: { id }, select: { status: true, vendorId: true, categoryId: true, updatedAt: true } });
        if (!currentSource || currentSource.status !== 'AWARDED' || currentSource.vendorId !== awardedVendorId || currentSource.updatedAt.getTime() !== source.updatedAt.getTime())
          throw new ConflictException('Awarded opportunity required');
        const evaluation = await tx.procurementRecord.findFirst({ where: { type: 'evaluations', parentId: id, status: 'APPROVED' } });
        if (!evaluation || evaluation.vendorId !== awardedVendorId) throw new ConflictException('Approved evaluation for awarded vendor required');
        const bid = await tx.bid.findFirst({ where: { recordId: id, vendorId: awardedVendorId } });
        if (!bid) throw new ConflictException('Winning bid not found');
        const existingOrder = await tx.procurementRecord.count({ where: { type: 'orders', parentId: id, status: { not: 'CANCELLED' } } });
        if (existingOrder) throw new ConflictException('An order already exists');
        if (!currentSource.categoryId || !(await tx.vendor.findFirst({ where: { id: awardedVendorId, ...eligibleVendorWhere(currentSource.categoryId) }, select: { id: true } })))
          throw new ConflictException('Awarded vendor is no longer eligible for purchase order conversion');
        const requisition = source.parentId
          ? await tx.procurementRecord.findUnique({ where: { id: source.parentId } })
          : null;
        if (
          !requisition ||
          requisition.type !== 'requisitions' ||
          !requisition.budgetId ||
          Number(requisition.reservedAmount) <= 0
        )
          throw new ConflictException('Approved, funded requisition required');
        const budget = await tx.budget.findUnique({ where: { id: requisition.budgetId } });
        if (!budget) throw new ConflictException('Budget not found');
        const delta = Number(bid.amount) - Number(requisition.reservedAmount);
        if (
          Number(budget.committed) + Number(budget.spent) + delta >
          Number(budget.allocation) + 0.01
        )
          throw new ConflictException('Award exceeds available budget');
        await tx.budget.update({
          where: { id: budget.id },
          data: { committed: { increment: delta } },
        });
        await tx.procurementRecord.update({
          where: { id: requisition.id },
          data: { reservedAmount: 0 },
        });
        const order = await tx.procurementRecord.create({
          data: {
            number: `PO-${new Date().getFullYear()}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
            type: 'orders',
            title: source.title,
            description: source.description,
            ownerId: request.profile.id,
            parentId: id,
            vendorId: source.vendorId,
            divisionId: source.divisionId,
            categoryId: source.categoryId,
            budgetId: budget.id,
            amount: bid.amount,
            reservedAmount: bid.amount,
            status: 'DRAFT',
            data: { winningBidId: bid.id, sourceNumber: source.number },
            lines: {
              create: [
                { description: source.title, unit: 'LOT', quantity: 1, unitPrice: bid.amount },
              ],
            },
          },
        });
        await tx.auditLog.create({
          data: {
            actorId: request.profile.id,
            action: 'CONVERT_TO_ORDER',
            entity: 'orders',
            entityId: order.id,
            after: { sourceId: id, vendorId: order.vendorId, amount: String(order.amount) },
          },
        });
        return order;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
    );
  }

  @Get('orders/:id/export')
  async exportOrder(@Req() request: AuthRequest, @Param('id') id: string, @Res() response: Response) {
    if (!can(request.profile.role, 'orders', 'read')) throw new ForbiddenException();
    const order = await this.records.get(request.profile, 'orders', id);
    const pdf = await PDFDocument.create();
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
    let page = pdf.addPage([595, 842]);
    let y = 798;
    const clean = (value: unknown) => String(value ?? '—').replace(/[^\x20-\x7E]/g, ' ').slice(0, 2000);
    const line = (label: string, value: unknown, strong = false) => {
      const content = `${label}: ${clean(value)}`;
      for (let offset = 0; offset < content.length; offset += 88) {
        if (y < 50) { page = pdf.addPage([595, 842]); y = 798; }
        page.drawText(content.slice(offset, offset + 88), { x: 38, y, size: 10, font: strong ? bold : font });
        y -= 18;
      }
    };
    page.drawText('Purchase Order', { x: 38, y, size: 20, font: bold }); y -= 36;
    line('Number', order.number, true);
    line('Status', order.status);
    line('Title', order.title);
    line('Vendor', order.vendor?.name);
    line('Total IDR', Number(order.amount ?? 0).toFixed(2), true);
    line('Delivery date', order.dueAt?.toISOString().slice(0, 10) ?? '—');
    const terms = order.data && typeof order.data === 'object' && !Array.isArray(order.data) ? order.data.paymentTerms : undefined;
    line('Payment terms', terms);
    y -= 12;
    page.drawText('Items', { x: 38, y, size: 13, font: bold }); y -= 25;
    for (const item of order.lines) {
      line('Description', item.description);
      line('Quantity', `${item.quantity} ${item.unit}`);
      line('Unit price IDR', item.unitPrice);
      line('Tax / discount', `${item.taxRate}% / IDR ${item.discount}`);
      y -= 8;
    }
    await prisma.auditLog.create({ data: { actorId: request.profile.id, action: 'EXPORT_ORDER', entity: 'orders', entityId: id, after: { format: 'pdf' } } });
    response.setHeader('Content-Disposition', `attachment; filename="${order.number}.pdf"`);
    response.setHeader('Cache-Control', 'private, no-store');
    response.type('application/pdf').send(Buffer.from(await pdf.save()));
  }

  @Post('orders/:id/cancel')
  async cancelOrder(@Req() request: AuthRequest, @Param('id') id: string, @Body() body: unknown) {
    if (!['SUPER_ADMIN', 'PROCUREMENT_OFFICER', 'PROCUREMENT_MANAGER'].includes(request.profile.role))
      throw new ForbiddenException();
    const parsed = z.object({ reason: z.string().trim().min(3).max(2000) }).safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return prisma.$transaction(async (tx) => {
      const order = await tx.procurementRecord.findUnique({ where: { id } });
      if (!order || order.type !== 'orders') throw new ConflictException('Purchase order not found');
      if (!['DRAFT', 'REVISION_REQUIRED', 'REJECTED', 'IN_REVIEW', 'APPROVED'].includes(order.status))
        throw new ConflictException('This purchase order can no longer be cancelled');
      const [receipts, invoices, contracts] = await Promise.all([
        tx.receipt.count({ where: { recordId: id } }),
        tx.invoice.count({ where: { recordId: id } }),
        tx.procurementRecord.count({ where: { parentId: id, type: 'contracts', status: { not: 'CANCELLED' } } }),
      ]);
      if (receipts || invoices || contracts)
        throw new ConflictException('Purchase order has receipts, invoices or an active contract');
      if (!order.budgetId || !order.parentId || Number(order.reservedAmount) <= 0)
        throw new ConflictException('Purchase order has no releasable budget commitment');
      const source = await tx.procurementRecord.findUnique({ where: { id: order.parentId } });
      const requisition = source?.parentId
        ? await tx.procurementRecord.findUnique({ where: { id: source.parentId } })
        : null;
      if (!source || !['rfqs', 'tenders'].includes(source.type) || !requisition ||
          requisition.type !== 'requisitions' || requisition.budgetId !== order.budgetId ||
          Number(requisition.reservedAmount) !== 0 || !requisition.amount)
        throw new ConflictException('Source requisition cannot be restored safely');
      const budget = await tx.budget.findUnique({ where: { id: order.budgetId } });
      if (!budget || Number(budget.committed) + 0.01 < Number(order.reservedAmount))
        throw new ConflictException('Budget commitment is inconsistent');
      const restoredCommitted = Number(budget.committed) - Number(order.reservedAmount) + Number(requisition.amount);
      if (restoredCommitted + Number(budget.spent) > Number(budget.allocation) + 0.01)
        throw new ConflictException('Insufficient allocation to restore the original requisition commitment');
      await tx.budget.update({ where: { id: budget.id }, data: {
        committed: { increment: Number(requisition.amount) - Number(order.reservedAmount) },
      } });
      await tx.procurementRecord.update({ where: { id: requisition.id, reservedAmount: 0 }, data: {
        reservedAmount: requisition.amount,
      } });
      const cancelled = await tx.procurementRecord.update({ where: { id, status: order.status }, data: {
        status: 'CANCELLED', reservedAmount: 0, closedAt: new Date(),
      } });
      await tx.auditLog.create({ data: {
        actorId: request.profile.id, action: 'CANCEL_ORDER', entity: 'orders', entityId: id,
        before: { status: order.status, reservedAmount: String(order.reservedAmount) },
        after: { status: cancelled.status, reason: parsed.data.reason, restoredRequisitionId: requisition.id },
      } });
      await tx.notification.create({ data: {
        userId: order.ownerId, title: 'Purchase order cancelled',
        message: `${order.number}: ${parsed.data.reason}`,
      } });
      return cancelled;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  @Post('orders/:id/dispatch')
  async dispatchOrder(@Req() request: AuthRequest, @Param('id') id: string) {
    if (!['SUPER_ADMIN', 'PROCUREMENT_OFFICER'].includes(request.profile.role))
      throw new ForbiddenException();
    return prisma.$transaction(async (tx) => {
      const order = await tx.procurementRecord.findUnique({ where: { id } });
      if (!order || order.type !== 'orders' || order.status !== 'APPROVED' || !order.vendorId)
        throw new ConflictException('Approved purchase order with vendor required');
      const vendorUsers = await tx.userProfile.findMany({ where: {
        vendorId: order.vendorId, role: 'VENDOR', active: true,
      }, select: { id: true } });
      if (!vendorUsers.length) throw new ConflictException('Vendor has no active portal account');
      const dispatched = await tx.procurementRecord.update({ where: { id, status: 'APPROVED' }, data: {
        status: 'ACTIVE',
      } });
      await tx.notification.createMany({ data: vendorUsers.map(user => ({
        userId: user.id, title: 'Purchase order issued',
        message: `${order.number}: ${order.title}`,
      })) });
      await tx.auditLog.create({ data: {
        actorId: request.profile.id, action: 'DISPATCH_ORDER', entity: 'orders', entityId: id,
        after: { vendorId: order.vendorId, recipientCount: vendorUsers.length },
      } });
      return dispatched;
    });
  }
}
