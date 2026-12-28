import { BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get, NotFoundException, Param, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Prisma, prisma } from '@eproc/database';
import { z } from 'zod';
import { AuthGuard, AuthRequest, supabaseAdmin } from './auth.guard';
import { can, ModuleName, modules } from './permissions';

const bucket = 'procurement-documents';
const allowedMimes = ['application/pdf', 'image/jpeg', 'image/png', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'];
const fileFields = z.object({ name: z.string().trim().min(1).max(200), mimeType: z.enum(allowedMimes as [string, ...string[]]), size: z.number().int().positive().max(20 * 1024 * 1024), recordId: z.string().uuid().optional(), vendorId: z.string().uuid().optional(), invoiceId: z.string().uuid().optional(), bidId: z.string().uuid().optional(), purpose: z.enum(['INVOICE', 'PAYMENT_PROOF', 'LEGAL', 'TAX', 'LICENSE', 'BID']).optional(), expiresAt: z.coerce.date().optional() });
const oneTarget = (value: { recordId?: string; vendorId?: string; invoiceId?: string; bidId?: string }) => [value.recordId, value.vendorId, value.invoiceId, value.bidId].filter(Boolean).length === 1;
const validPurpose = (value: { vendorId?: string; invoiceId?: string; bidId?: string; purpose?: string }) => value.vendorId ? ['LEGAL', 'TAX', 'LICENSE'].includes(value.purpose ?? '') : value.invoiceId ? ['INVOICE', 'PAYMENT_PROOF'].includes(value.purpose ?? '') : value.bidId ? value.purpose === 'BID' : !value.purpose;
const fileInput = fileFields.refine(oneTarget, 'Provide exactly one document target').refine(validPurpose, 'Document purpose must match its target');
const completeInput = fileFields.extend({ path: z.string().min(1) }).refine(oneTarget, 'Provide exactly one document target').refine(validPurpose, 'Document purpose must match its target');
const documentView = { id: true, name: true, mimeType: true, size: true, purpose: true, expiresAt: true, createdAt: true, verifiedAt: true, rejectedAt: true, verificationNote: true } as const;

@ApiTags('documents')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller('documents')
export class DocumentsController {
  private async authorize(request: AuthRequest, data: { recordId?: string; vendorId?: string; invoiceId?: string; bidId?: string; purpose?: string }, write: boolean) {
    if (data.bidId) {
      const bid = await prisma.bid.findUnique({ where: { id: data.bidId }, include: { record: { select: { type: true, status: true, dueAt: true } } } });
      if (!bid || !['rfqs', 'tenders'].includes(bid.record.type)) throw new NotFoundException();
      const vendorOwns = request.profile.role === 'VENDOR' && !!request.profile.vendorId && bid.vendorId === request.profile.vendorId;
      if (write) {
        if (!vendorOwns || !['PUBLISHED', 'OPEN'].includes(bid.record.status) || !bid.record.dueAt || bid.record.dueAt <= new Date()) throw new ForbiddenException();
      } else if (!vendorOwns) {
        if (!can(request.profile.role, bid.record.type as ModuleName, 'write') || !bid.record.dueAt || bid.record.dueAt > new Date()) throw new ForbiddenException('Bid documents remain sealed until the deadline');
      }
      return;
    }
    if (data.invoiceId) {
      const invoice = await prisma.invoice.findUnique({ where: { id: data.invoiceId }, include: { record: true } });
      if (!invoice) throw new NotFoundException();
      const vendorOwns = request.profile.role === 'VENDOR' && !!request.profile.vendorId && invoice.record.vendorId === request.profile.vendorId && ['ACTIVE', 'COMPLETED'].includes(invoice.record.status);
      const finance = ['SUPER_ADMIN', 'FINANCE'].includes(request.profile.role);
      if (!can(request.profile.role, 'invoices', 'read') || (request.profile.role === 'VENDOR' && !vendorOwns)) throw new ForbiddenException();
      if (write && !((data.purpose === 'INVOICE' && invoice.status === 'SUBMITTED' && (vendorOwns || finance)) || (data.purpose === 'PAYMENT_PROOF' && invoice.status === 'APPROVED' && finance))) throw new ForbiddenException();
      return;
    }
    if (data.recordId) {
      const record = await prisma.procurementRecord.findUnique({ where: { id: data.recordId } });
      if (!record || !(record.type in modules)) throw new NotFoundException();
      const module = record.type as ModuleName;
      if (request.profile.role === 'VENDOR' && ['orders', 'contracts'].includes(module) && !['ACTIVE', 'COMPLETED'].includes(record.status)) throw new ForbiddenException();
      if (request.profile.role === 'VENDOR' && ['rfqs', 'tenders'].includes(module) && !['PUBLISHED', 'OPEN', 'CLOSED', 'AWARDED'].includes(record.status)) throw new ForbiddenException();
      const evaluationAuthor = write && record.type === 'evaluations' && record.status === 'IN_REVIEW' && record.ownerId === request.profile.id && ['PROCUREMENT_OFFICER', 'TENDER_COMMITTEE', 'SUPER_ADMIN'].includes(request.profile.role);
      if (!evaluationAuthor && !can(request.profile.role, module, write ? 'write' : 'read')) throw new ForbiddenException();
      if (request.profile.role === 'VENDOR' && (!request.profile.vendorId || record.vendorId !== request.profile.vendorId)) {
        const visibleStatus = ['PUBLISHED', 'OPEN', 'CLOSED', 'AWARDED'].includes(record.status);
        const mode = record.data && typeof record.data === 'object' && !Array.isArray(record.data) ? record.data.mode : undefined;
        const openTender = record.type === 'tenders' && mode === 'OPEN' && visibleStatus;
        const invited = visibleStatus && !!request.profile.vendorId && !!(await prisma.opportunityInvitation.findUnique({ where: { recordId_vendorId: { recordId: record.id, vendorId: request.profile.vendorId } } }));
        if (!openTender && !invited) throw new ForbiddenException();
      }
      if (request.profile.role === 'REQUESTER') {
        const ownDivisionPlan = !write && record.type === 'planning' && !!request.profile.divisionId && record.divisionId === request.profile.divisionId;
        if (record.ownerId !== request.profile.id && !ownDivisionPlan) throw new ForbiddenException();
      }
      if (write && !['DRAFT', 'REVISION_REQUIRED'].includes(record.status) && !(record.type === 'tenders' && record.status === 'APPROVED') && !evaluationAuthor) throw new BadRequestException('Documents can only be added to editable records');
      return;
    }
    if (data.vendorId) {
      if (request.profile.role === 'VENDOR' && data.vendorId === request.profile.vendorId) return;
      if (['SUPER_ADMIN', 'PROCUREMENT_OFFICER', 'PROCUREMENT_MANAGER', 'AUDITOR'].includes(request.profile.role) && !write) return;
      if (['SUPER_ADMIN', 'PROCUREMENT_OFFICER'].includes(request.profile.role) && write) return;
    }
    throw new ForbiddenException();
  }

  private async recheckUploadState(tx: Prisma.TransactionClient, request: AuthRequest, data: { recordId?: string; vendorId?: string; invoiceId?: string; bidId?: string; purpose?: string }) {
    if (data.invoiceId) {
      const invoice = await tx.invoice.findUnique({ where: { id: data.invoiceId }, include: { record: { select: { vendorId: true, status: true } } } });
      if (!invoice) throw new NotFoundException();
      const vendorOwns = request.profile.role === 'VENDOR' && !!request.profile.vendorId && invoice.record.vendorId === request.profile.vendorId && ['ACTIVE', 'COMPLETED'].includes(invoice.record.status);
      const finance = ['SUPER_ADMIN', 'FINANCE'].includes(request.profile.role);
      if (!((data.purpose === 'INVOICE' && invoice.status === 'SUBMITTED' && (vendorOwns || finance)) || (data.purpose === 'PAYMENT_PROOF' && invoice.status === 'APPROVED' && finance))) throw new ConflictException('Invoice no longer accepts this document');
    }
    if (data.recordId) {
      const record = await tx.procurementRecord.findUnique({ where: { id: data.recordId }, select: { type: true, status: true, ownerId: true, divisionId: true } });
      if (!record || !(record.type in modules)) throw new NotFoundException();
      const module = record.type as ModuleName;
      const evaluationAuthor = record.type === 'evaluations' && record.status === 'IN_REVIEW' && record.ownerId === request.profile.id && ['PROCUREMENT_OFFICER', 'TENDER_COMMITTEE', 'SUPER_ADMIN'].includes(request.profile.role);
      if (!evaluationAuthor && !can(request.profile.role, module, 'write')) throw new ForbiddenException();
      if (request.profile.role === 'REQUESTER' && record.ownerId !== request.profile.id) throw new ForbiddenException();
      if (!['DRAFT', 'REVISION_REQUIRED'].includes(record.status) && !(record.type === 'tenders' && record.status === 'APPROVED') && !evaluationAuthor) throw new ConflictException('Record no longer accepts documents');
    }
    if (data.bidId) {
      const bid = await tx.bid.findUnique({ where: { id: data.bidId }, include: { record: { select: { type: true, status: true, dueAt: true } } } });
      if (!bid || !['rfqs', 'tenders'].includes(bid.record.type)) throw new NotFoundException();
      const vendorOwns = request.profile.role === 'VENDOR' && !!request.profile.vendorId && bid.vendorId === request.profile.vendorId;
      if (!vendorOwns || !['PUBLISHED', 'OPEN'].includes(bid.record.status) || !bid.record.dueAt || bid.record.dueAt <= new Date()) throw new ConflictException('Bid no longer accepts documents');
    }
  }

  @Post('upload-intent')
  async uploadIntent(@Req() request: AuthRequest, @Body() body: unknown) {
    const parsed = fileInput.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    await this.authorize(request, parsed.data, true);
    const key = `${request.profile.id}/${parsed.data.recordId ?? parsed.data.vendorId ?? parsed.data.invoiceId ?? parsed.data.bidId}/${crypto.randomUUID()}`;
    const { data, error } = await supabaseAdmin().storage.from(bucket).createSignedUploadUrl(key);
    if (error || !data) throw new BadRequestException(error?.message ?? 'Unable to start upload');
    return { path: key, token: data.token, bucket };
  }

  @Post('complete')
  async complete(@Req() request: AuthRequest, @Body() body: unknown) {
    const parsed = completeInput.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    await this.authorize(request, parsed.data, true);
    const { name, mimeType, size, recordId, vendorId, invoiceId, bidId, purpose, expiresAt, path } = parsed.data;
    if (!path.startsWith(`${request.profile.id}/${recordId ?? vendorId ?? invoiceId ?? bidId}/`)) throw new ForbiddenException('Invalid upload path');
    const { data: object, error } = await supabaseAdmin().storage.from(bucket).info(path);
    if (error || !object) throw new BadRequestException('Uploaded file was not found');
    if (object.size !== size || object.contentType !== mimeType) throw new BadRequestException('Uploaded file metadata does not match');
    return prisma.$transaction(async tx => {
      await this.recheckUploadState(tx, request, parsed.data);
      const document = await tx.document.create({ data: { name, mimeType, size, storagePath: path, recordId, vendorId, invoiceId, bidId, purpose, expiresAt } });
      await tx.auditLog.create({ data: { actorId: request.profile.id, action: 'UPLOAD_DOCUMENT', entity: 'document', entityId: document.id, after: { name, recordId, vendorId, invoiceId, bidId, purpose } } });
      return document;
    });
  }

  @Get('record/:recordId')
  async recordDocuments(@Req() request: AuthRequest, @Param('recordId') recordId: string) { await this.authorize(request, { recordId }, false); const items = await prisma.document.findMany({ where: { recordId }, select: documentView, orderBy: { createdAt: 'desc' } }); return request.profile.role === 'VENDOR' ? items.map(item => ({ ...item, verificationNote: null })) : items; }

  @Get('vendor/:vendorId')
  async vendorDocuments(@Req() request: AuthRequest, @Param('vendorId') vendorId: string) { await this.authorize(request, { vendorId }, false); return prisma.document.findMany({ where: { vendorId }, select: documentView, orderBy: { createdAt: 'desc' } }); }

  @Get('invoice/:invoiceId')
  async invoiceDocuments(@Req() request: AuthRequest, @Param('invoiceId') invoiceId: string) { await this.authorize(request, { invoiceId }, false); return prisma.document.findMany({ where: { invoiceId }, select: documentView, orderBy: { createdAt: 'desc' } }); }

  @Get('bid/:bidId')
  async bidDocuments(@Req() request: AuthRequest, @Param('bidId') bidId: string) { await this.authorize(request, { bidId }, false); return prisma.document.findMany({ where: { bidId }, select: documentView, orderBy: { createdAt: 'desc' } }); }

  @Get(':id/download')
  async download(@Req() request: AuthRequest, @Param('id') id: string) {
    const document = await prisma.document.findUnique({ where: { id } });
    if (!document) throw new NotFoundException();
    await this.authorize(request, { recordId: document.recordId ?? undefined, vendorId: document.vendorId ?? undefined, invoiceId: document.invoiceId ?? undefined, bidId: document.bidId ?? undefined }, false);
    const { data, error } = await supabaseAdmin().storage.from(bucket).createSignedUrl(document.storagePath, 60, { download: document.name });
    if (error || !data) throw new BadRequestException(error?.message ?? 'Unable to download file');
    await prisma.auditLog.create({ data: { actorId: request.profile.id, action: 'DOWNLOAD_DOCUMENT', entity: 'document', entityId: id, after: { name: document.name, purpose: document.purpose ?? null } } });
    return { url: data.signedUrl };
  }

  @Post(':id/verify-contract')
  async verifyContract(@Req() request: AuthRequest, @Param('id') id: string, @Body() body: unknown) {
    if (!['LEGAL', 'SUPER_ADMIN'].includes(request.profile.role)) throw new ForbiddenException();
    const parsed = z.object({ decision: z.enum(['VERIFIED', 'REJECTED']), note: z.string().trim().min(3).max(2000) }).safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return prisma.$transaction(async tx => {
      const document = await tx.document.findUnique({ where: { id }, include: { record: true } });
      if (!document?.record || document.record.type !== 'contracts') throw new NotFoundException('Contract document not found');
      if (!['DRAFT', 'IN_REVIEW', 'REVISION_REQUIRED'].includes(document.record.status)) throw new BadRequestException('Contract document review is closed');
      const updated = await tx.document.update({ where: { id }, data: {
        verifiedAt: parsed.data.decision === 'VERIFIED' ? new Date() : null,
        rejectedAt: parsed.data.decision === 'REJECTED' ? new Date() : null,
        verifiedById: request.profile.id,
        verificationNote: parsed.data.note,
      } });
      await tx.auditLog.create({ data: {
        actorId: request.profile.id, action: `CONTRACT_DOCUMENT_${parsed.data.decision}`,
        entity: 'contracts', entityId: document.record.id,
        after: { documentId: id, name: document.name, note: parsed.data.note },
      } });
      return updated;
    });
  }

  @Post(':id/verify-vendor')
  async verifyVendor(@Req() request: AuthRequest, @Param('id') id: string, @Body() body: unknown) {
    if (!['PROCUREMENT_OFFICER', 'SUPER_ADMIN'].includes(request.profile.role)) throw new ForbiddenException();
    const parsed = z.object({ decision: z.enum(['VERIFIED', 'REJECTED']), note: z.string().trim().min(3).max(2000) }).safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return prisma.$transaction(async tx => {
      const document = await tx.document.findUnique({ where: { id } });
      if (!document?.vendorId || !['LEGAL', 'TAX', 'LICENSE'].includes(document.purpose ?? '')) throw new NotFoundException('Vendor document not found');
      if (parsed.data.decision === 'VERIFIED' && document.expiresAt && document.expiresAt <= new Date())
        throw new BadRequestException('Expired document cannot be verified');
      const updated = await tx.document.update({ where: { id }, data: {
        verifiedAt: parsed.data.decision === 'VERIFIED' ? new Date() : null,
        rejectedAt: parsed.data.decision === 'REJECTED' ? new Date() : null,
        verifiedById: request.profile.id,
        verificationNote: parsed.data.note,
      } });
      await tx.auditLog.create({ data: {
        actorId: request.profile.id, action: `VENDOR_DOCUMENT_${parsed.data.decision}`,
        entity: 'vendor', entityId: document.vendorId,
        after: { documentId: id, name: document.name, decision: parsed.data.decision, note: parsed.data.note },
      } });
      return { id: updated.id, verifiedAt: updated.verifiedAt, rejectedAt: updated.rejectedAt, verificationNote: updated.verificationNote };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }
}
