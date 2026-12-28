import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, prisma, RecordStatus, UserProfile } from '@eproc/database';
import { recordInput } from './records.dto';
import { ModuleName } from './permissions';
import { calculateOrderTotal } from './workflow.math';
import { eligibleVendorWhere } from './vendor-eligibility';

const prefixes: Record<ModuleName, string> = { planning: 'PLAN', requisitions: 'PR', rfqs: 'RFQ', tenders: 'TND', evaluations: 'EVAL', orders: 'PO', contracts: 'CTR', receipts: 'RCV', invoices: 'INV', performance: 'PERF' };

@Injectable()
export class RecordsService {
  private async validateCatalogLines(tx: Prisma.TransactionClient, lines: { catalogItemId?: string; unit: string }[], categoryId: string | null | undefined) {
    const ids = [...new Set(lines.map(line => line.catalogItemId).filter((id): id is string => !!id))];
    if (!ids.length) return;
    if (!categoryId) throw new BadRequestException('Catalog items require a category');
    const items = await tx.catalogItem.findMany({ where: { id: { in: ids }, categoryId, active: true }, select: { id: true, unit: true } });
    if (items.length !== ids.length || lines.some(line => line.catalogItemId && items.find(item => item.id === line.catalogItemId)?.unit !== line.unit))
      throw new BadRequestException('Catalog item must be active, match the category and use its standard unit');
  }

  scope(profile: UserProfile, module: ModuleName): Prisma.ProcurementRecordWhereInput {
    const where: Prisma.ProcurementRecordWhereInput = { type: module };
    if (profile.role === 'REQUESTER') {
      if (module === 'planning') where.divisionId = profile.divisionId ?? '00000000-0000-0000-0000-000000000000';
      else where.ownerId = profile.id;
    }
    if (profile.role === 'VENDOR') {
      const vendorId = profile.vendorId ?? '00000000-0000-0000-0000-000000000000';
      if (module === 'rfqs' || module === 'tenders') where.OR = [{ vendorId, status: { in: ['PUBLISHED', 'OPEN', 'CLOSED', 'AWARDED'] } }, { invitations: { some: { vendorId } }, status: { in: ['PUBLISHED', 'OPEN', 'CLOSED', 'AWARDED'] } }, ...(module === 'tenders' ? [{ data: { path: ['mode'], equals: 'OPEN' }, status: { in: ['PUBLISHED', 'OPEN', 'CLOSED', 'AWARDED'] } } as Prisma.ProcurementRecordWhereInput] : [])];
      else {
        where.vendorId = vendorId;
        if (module === 'orders' || module === 'contracts') where.status = { in: ['ACTIVE', 'COMPLETED'] };
      }
    }
    return where;
  }

  async list(profile: UserProfile, module: ModuleName, query: { search?: string; status?: RecordStatus; page?: string; pageSize?: string; sort?: string }) {
    if (query.search && query.search.length > 200) throw new BadRequestException('Search is too long');
    if (query.status && !Object.values(RecordStatus).includes(query.status)) throw new BadRequestException('Unknown record status');
    const allowedSorts = ['created-desc', 'created-asc', 'title-asc', 'title-desc', 'number-asc', 'number-desc'] as const;
    if (query.sort && !allowedSorts.includes(query.sort as typeof allowedSorts[number])) throw new BadRequestException('Unknown sort order');
    const sort = query.sort ?? 'created-desc';
    const direction = sort.endsWith('asc') ? 'asc' : 'desc';
    const orderBy: Prisma.ProcurementRecordOrderByWithRelationInput[] = [sort.startsWith('title') ? { title: direction } : sort.startsWith('number') ? { number: direction } : { createdAt: direction }, { id: 'asc' }];
    const page = query.page === undefined ? 1 : Number(query.page);
    const pageSize = query.pageSize === undefined ? 20 : Number(query.pageSize);
    if (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 100) throw new BadRequestException('Invalid pagination');
    const where: Prisma.ProcurementRecordWhereInput = { AND: [this.scope(profile, module), query.search ? { OR: [{ title: { contains: query.search, mode: 'insensitive' } }, { number: { contains: query.search, mode: 'insensitive' } }] } : {}, query.status ? { status: query.status } : {}] };
    const [items, total] = await prisma.$transaction([prisma.procurementRecord.findMany({ where, orderBy, skip: (page - 1) * pageSize, take: pageSize, include: { vendor: profile.role === 'VENDOR' && ['rfqs', 'tenders'].includes(module) ? false : { select: { name: true } }, division: { select: { name: true, code: true } }, category: { select: { name: true, kind: true } } } }), prisma.procurementRecord.count({ where })]);
    return { items: profile.role === 'VENDOR' && ['rfqs', 'tenders'].includes(module) ? items.map(item => ({ ...item, vendorId: item.vendorId === profile.vendorId ? item.vendorId : null })) : items, total, page, pageSize };
  }

  async get(profile: UserProfile, module: ModuleName, id: string) {
    const record = await prisma.procurementRecord.findFirst({ where: { AND: [this.scope(profile, module), { id }] }, include: { lines: true, vendor: profile.role === 'VENDOR' && !['orders', 'contracts'].includes(module) ? false : { select: { name: true } }, approvals: profile.role === 'VENDOR' ? false : true, children: profile.role === 'VENDOR' ? false : { where: { type: 'orders' }, select: { id: true, number: true } }, invitations: profile.role === 'VENDOR' ? { where: { vendorId: profile.vendorId ?? '00000000-0000-0000-0000-000000000000' } } : { include: { vendor: true } } } });
    if (!record) throw new NotFoundException();
    if (profile.role === 'VENDOR') return ['rfqs', 'tenders'].includes(module) ? { ...record, vendorId: record.vendorId === profile.vendorId ? record.vendorId : null } : record;
    const history = await prisma.auditLog.findMany({ where: { entity: module, entityId: id }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 100 });
    return { ...record, history };
  }

  async history(profile: UserProfile, module: ModuleName, id: string, rawPage?: string) {
    if (profile.role === 'VENDOR') throw new NotFoundException();
    const page = rawPage === undefined ? 1 : Number(rawPage);
    if (!Number.isSafeInteger(page) || page < 1) throw new BadRequestException('Invalid history page');
    const record = await prisma.procurementRecord.findFirst({ where: { AND: [this.scope(profile, module), { id }] }, select: { id: true } });
    if (!record) throw new NotFoundException();
    const where = { entity: module, entityId: id };
    const [items, total] = await prisma.$transaction([
      prisma.auditLog.findMany({ where, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], skip: (page - 1) * 100, take: 100 }),
      prisma.auditLog.count({ where }),
    ]);
    return { items, total, page };
  }

  async create(profile: UserProfile, module: ModuleName, body: unknown) {
    if (!['planning', 'requisitions', 'rfqs', 'tenders'].includes(module)) throw new BadRequestException('Create this record through its workflow');
    const parsed = recordInput.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    const input = parsed.data;
    const createDataKeys = Object.keys(input.data);
    if (createDataKeys.some(key => key !== 'mode') || (createDataKeys.length && !['rfqs', 'tenders'].includes(module))) throw new BadRequestException('Unsupported record metadata');
    if (input.vendorId || (module !== 'requisitions' && input.lines.length) || (!['rfqs', 'tenders'].includes(module) && input.vendorIds !== undefined)) throw new BadRequestException('Vendor and line fields do not belong to this record type');
    if (module === 'planning' && input.parentId) throw new BadRequestException('Plan cannot have a parent record');
    if (module !== 'planning' && (input.budgetId || input.divisionId || input.categoryId)) throw new BadRequestException('Organization and budget are inherited from the parent record');
    if (input.startsAt && input.dueAt && input.startsAt > input.dueAt) throw new BadRequestException('Completion must follow start date');
    if (profile.role === 'REQUESTER' && input.divisionId && input.divisionId !== profile.divisionId) throw new BadRequestException('Use your own division');
    if (profile.role === 'VENDOR' && input.vendorId !== profile.vendorId) throw new BadRequestException('Use your own vendor');
    return prisma.$transaction(async tx => {
      let divisionId = input.divisionId;
      let categoryId = input.categoryId;
      let budgetId = input.budgetId;
      let amount = input.amount;
      if (module === 'planning') {
        if (!budgetId || !divisionId || !categoryId || !amount || !input.dueAt) throw new BadRequestException('Plan requires budget, division, category, estimate and schedule');
        const budget = await tx.budget.findUnique({ where: { id: budgetId } });
        if (!budget || budget.divisionId !== divisionId || budget.year !== input.dueAt.getFullYear()) throw new BadRequestException('Budget must match plan division and year');
        const existing = await tx.procurementRecord.aggregate({ where: { type: 'planning', budgetId, status: { not: 'CANCELLED' } }, _sum: { amount: true } });
        if (Number(existing._sum.amount ?? 0) + amount > Number(budget.allocation) + 0.01) throw new ConflictException('Plans exceed budget allocation');
      }
      if (module === 'requisitions') {
        if (!input.parentId || !input.lines.length) throw new BadRequestException('Requisition requires an approved plan and items');
        const plan = await tx.procurementRecord.findUnique({ where: { id: input.parentId } });
        if (!plan || plan.type !== 'planning' || plan.status !== 'APPROVED' || !plan.budgetId) throw new ConflictException('Approved procurement plan required');
        if (profile.divisionId !== plan.divisionId && profile.role !== 'SUPER_ADMIN') throw new BadRequestException('Plan must belong to your division');
        divisionId = plan.divisionId ?? undefined; categoryId = plan.categoryId ?? undefined; budgetId = plan.budgetId;
        await this.validateCatalogLines(tx, input.lines, categoryId);
        const total = calculateOrderTotal(input.lines);
        if (total <= 0 || amount !== undefined && Math.abs(total - amount) > 0.01) throw new BadRequestException('Requisition amount must match item total');
        amount = total;
      }
      if (module === 'rfqs' || module === 'tenders') {
        if (!input.parentId || !input.dueAt || input.dueAt <= new Date()) throw new BadRequestException('Sourcing requires an approved requisition and future bid deadline');
        const requisition = await tx.procurementRecord.findUnique({ where: { id: input.parentId } });
        if (!requisition || requisition.type !== 'requisitions' || requisition.status !== 'APPROVED') throw new ConflictException('Approved requisition required');
        divisionId = requisition.divisionId ?? undefined; categoryId = requisition.categoryId ?? undefined; budgetId = requisition.budgetId ?? undefined; amount = Number(requisition.amount ?? 0);
      }
      const vendorIds = [...new Set(input.vendorIds ?? [])];
      let mode: 'OPEN' | 'RESTRICTED' | undefined;
      if (module === 'rfqs' || module === 'tenders') {
        mode = module === 'rfqs' ? 'RESTRICTED' : input.data.mode === 'OPEN' ? 'OPEN' : input.data.mode === 'RESTRICTED' ? 'RESTRICTED' : undefined;
        if (!mode || (mode === 'RESTRICTED' && !vendorIds.length)) throw new BadRequestException('Restricted sourcing requires invited vendors');
        if (vendorIds.length) {
          if (!categoryId) throw new BadRequestException('Sourcing category is required');
          const eligible = await tx.vendor.count({ where: { id: { in: vendorIds }, ...eligibleVendorWhere(categoryId) } });
          if (eligible !== vendorIds.length) throw new BadRequestException('Invited vendors must be approved, match the category, and have current documents');
        }
      }
      const number = `${prefixes[module]}-${new Date().getFullYear()}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
      const record = await tx.procurementRecord.create({ data: { number, type: module, title: input.title, description: input.description, ownerId: profile.id, divisionId, categoryId, budgetId, vendorId: input.vendorId, parentId: input.parentId, amount, priority: input.priority, startsAt: module === 'tenders' ? input.startsAt ?? new Date() : input.startsAt, dueAt: input.dueAt, data: { ...input.data, ...(mode ? { mode } : {}) } as Prisma.InputJsonValue, lines: { create: input.lines.map(({ catalogItemId, ...line }) => ({ ...line, ...(catalogItemId ? { catalogItem: { connect: { id: catalogItemId } } } : {}) })) }, invitations: { create: vendorIds.map(vendorId => ({ vendorId })) } }, include: { lines: true } });
      await tx.auditLog.create({ data: { actorId: profile.id, action: 'CREATE', entity: module, entityId: record.id, after: { number, title: record.title } } });
      return record;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  async update(profile: UserProfile, module: ModuleName, id: string, body: unknown) {
    const parsed = recordInput.partial().safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    if (parsed.data.data !== undefined) {
      const keys = Object.keys(parsed.data.data);
      if (module !== 'orders' || keys.length !== 1 || keys[0] !== 'paymentTerms' || typeof parsed.data.data.paymentTerms !== 'string' || parsed.data.data.paymentTerms.trim().length < 3 || parsed.data.data.paymentTerms.length > 2000) throw new BadRequestException('Only purchase-order payment terms can be edited as metadata');
    }
    if (parsed.data.vendorIds !== undefined && !['rfqs', 'tenders'].includes(module)) throw new BadRequestException('Invitations are only available for sourcing');
    if (parsed.data.lines !== undefined && !['requisitions', 'orders'].includes(module)) throw new BadRequestException('Line items are not editable for this module');
    if (parsed.data.parentId !== undefined || parsed.data.budgetId !== undefined || parsed.data.divisionId !== undefined || parsed.data.categoryId !== undefined || parsed.data.vendorId !== undefined) throw new BadRequestException('Linked records, budget, division, category and vendor cannot be changed');
    const current = await this.get(profile, module, id);
    if (!['DRAFT', 'REVISION_REQUIRED'].includes(current.status)) throw new ConflictException('Only drafts or revision requests can be edited');
    const startsAt = parsed.data.startsAt ?? current.startsAt;
    const dueAt = parsed.data.dueAt ?? current.dueAt;
    if (startsAt && dueAt && startsAt >= dueAt) throw new BadRequestException('Completion must follow start date');
    if (module === 'planning' && parsed.data.dueAt && current.budgetId) {
      const budget = await prisma.budget.findUnique({ where: { id: current.budgetId }, select: { year: true } });
      if (!budget || parsed.data.dueAt.getFullYear() !== budget.year) throw new BadRequestException('Plan completion year must match its budget');
    }
    if (['rfqs', 'tenders'].includes(module) && dueAt && dueAt <= new Date()) throw new BadRequestException('Bid deadline must be in the future');
    if (profile.role === 'REQUESTER' && current.ownerId !== profile.id) throw new ConflictException('Only your own records can be edited');
    if (module === 'orders' && current.parentId && parsed.data.amount !== undefined && Math.abs(parsed.data.amount - Number(current.amount ?? 0)) > 0.01) throw new ConflictException('Awarded order amount cannot be changed');
    if (['requisitions', 'rfqs', 'tenders'].includes(module) && parsed.data.amount !== undefined) throw new BadRequestException('Amount is managed by the procurement workflow');
    if (module === 'planning' && parsed.data.amount !== undefined && parsed.data.amount <= 0) throw new BadRequestException('Plan estimate must be positive');
    if (module === 'rfqs' || module === 'tenders') {
      if (parsed.data.vendorIds && current.data && typeof current.data === 'object' && !Array.isArray(current.data) && current.data.mode === 'RESTRICTED' && !parsed.data.vendorIds.length) throw new BadRequestException('Restricted sourcing requires invited vendors');
    }
    const { lines, data, vendorIds, ...fields } = parsed.data;
    const revisedAmount = parsed.data.amount;
    let requisitionAmount: number | undefined;
    if (lines && ['orders', 'requisitions'].includes(module)) {
      const total = calculateOrderTotal(lines);
      if (!lines.length || total <= 0) throw new BadRequestException('Line total must be positive');
      if (module === 'orders' && Math.abs(total - Number(current.amount ?? 0)) > 0.01) throw new BadRequestException('Order line total must match the awarded amount');
      if (module === 'requisitions') requisitionAmount = total;
    }
    return prisma.$transaction(async tx => {
      if (module === 'planning' && revisedAmount !== undefined) {
        if (!current.budgetId) throw new ConflictException('Plan budget is missing');
        const [budget, otherPlans, approvedRequisitions] = await Promise.all([
          tx.budget.findUnique({ where: { id: current.budgetId } }),
          tx.procurementRecord.aggregate({ where: { type: 'planning', budgetId: current.budgetId, id: { not: id }, status: { not: 'CANCELLED' } }, _sum: { amount: true } }),
          tx.procurementRecord.aggregate({ where: { type: 'requisitions', parentId: id, status: 'APPROVED' }, _sum: { amount: true } }),
        ]);
        if (!budget || Number(otherPlans._sum.amount ?? 0) + revisedAmount > Number(budget.allocation) + 0.01)
          throw new ConflictException('Revised plan exceeds budget allocation');
        if (revisedAmount + 0.01 < Number(approvedRequisitions._sum.amount ?? 0))
          throw new ConflictException('Revised plan cannot be below approved requisitions');
      }
      if (module === 'requisitions' && requisitionAmount !== undefined) {
        if (!current.parentId) throw new ConflictException('Source plan is missing');
        const [plan, approved] = await Promise.all([
          tx.procurementRecord.findUnique({ where: { id: current.parentId }, select: { type: true, status: true, amount: true } }),
          tx.procurementRecord.aggregate({ where: { type: 'requisitions', parentId: current.parentId, id: { not: id }, status: 'APPROVED' }, _sum: { amount: true } }),
        ]);
        if (!plan || plan.type !== 'planning' || plan.status !== 'APPROVED' || Number(approved._sum.amount ?? 0) + requisitionAmount > Number(plan.amount ?? 0) + 0.01)
          throw new ConflictException('Revised requisition exceeds its approved plan');
      }
      if (vendorIds && (module === 'rfqs' || module === 'tenders')) {
        const unique = [...new Set(vendorIds)];
        if (!current.categoryId) throw new BadRequestException('Sourcing category is required');
        const eligible = await tx.vendor.count({ where: { id: { in: unique }, ...eligibleVendorWhere(current.categoryId) } });
        if (eligible !== unique.length) throw new BadRequestException('Invited vendors must be approved, match the category, and have current documents');
        await tx.opportunityInvitation.deleteMany({ where: { recordId: id } });
        if (unique.length) await tx.opportunityInvitation.createMany({ data: unique.map(vendorId => ({ recordId: id, vendorId })) });
      }
      if (lines) { await this.validateCatalogLines(tx, lines, current.categoryId); await tx.recordLine.deleteMany({ where: { recordId: id } }); await tx.recordLine.createMany({ data: lines.map(line => ({ ...line, recordId: id })) }); }
      const existingData = current.data && typeof current.data === 'object' && !Array.isArray(current.data) ? current.data : {};
      const updated = await tx.procurementRecord.update({ where: { id, version: current.version, status: current.status }, data: { ...fields, ...(requisitionAmount !== undefined ? { amount: requisitionAmount } : {}), ...(data ? { data: { ...existingData, ...data } as Prisma.InputJsonValue } : {}), version: { increment: 1 } } });
      await tx.auditLog.create({ data: { actorId: profile.id, action: 'UPDATE', entity: module, entityId: id, before: { version: current.version }, after: { version: updated.version } } });
      return updated;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }
}
