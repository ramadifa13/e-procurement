import { BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get, NotFoundException, Param, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Prisma, prisma } from '@eproc/database';
import { z } from 'zod';
import { AuthGuard, AuthRequest } from './auth.guard';
import { can } from './permissions';

const receiptInput = z.object({ lineId: z.string().uuid(), quantity: z.number().positive().finite().max(Number.MAX_SAFE_INTEGER / 1000).refine(n => new Prisma.Decimal(n).decimalPlaces() <= 3), accepted: z.boolean(), discrepancy: z.string().trim().min(3).optional(), trackingNumber: z.string().trim().max(120).optional(), deliveredAt: z.coerce.date().optional() }).refine(value => value.accepted || !!value.discrepancy, 'Discrepancy required for rejected goods');
const invoiceInput = z.object({ orderId: z.string().uuid(), number: z.string().trim().min(3).max(80), amount: z.number().positive().finite().max(Number.MAX_SAFE_INTEGER / 100).refine(n => new Prisma.Decimal(n).decimalPlaces() <= 2), dueAt: z.coerce.date() });
const approvedOrders = ['APPROVED', 'ACTIVE', 'COMPLETED'];

@ApiTags('fulfillment')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller('fulfillment')
export class FulfillmentController {
  private async order(request: AuthRequest, id: string) {
    const order = await prisma.procurementRecord.findUnique({ where: { id }, include: { lines: true } });
    if (!order || order.type !== 'orders') throw new NotFoundException('Purchase order not found');
    if (request.profile.role === 'VENDOR' && (!request.profile.vendorId || order.vendorId !== request.profile.vendorId || !['ACTIVE', 'COMPLETED'].includes(order.status))) throw new ForbiddenException();
    if (!['SUPER_ADMIN', 'PROCUREMENT_OFFICER', 'PROCUREMENT_MANAGER', 'FINANCE', 'WAREHOUSE', 'VENDOR', 'MANAGEMENT', 'AUDITOR'].includes(request.profile.role)) throw new ForbiddenException();
    return order;
  }

  @Get('orders/:id/receipts')
  async receipts(@Req() request: AuthRequest, @Param('id') id: string) {
    await this.order(request, id);
    return prisma.receipt.findMany({ where: { recordId: id }, include: { line: true }, orderBy: { receivedAt: 'desc' } });
  }

  @Get('orders/:id/bast')
  async bast(@Req() request: AuthRequest, @Param('id') id: string) {
    await this.order(request, id);
    return prisma.receiptCertificate.findUnique({ where: { recordId: id } });
  }

  @Post('orders/:id/bast')
  async issueBast(@Req() request: AuthRequest, @Param('id') id: string, @Body() body: unknown) {
    if (!['SUPER_ADMIN', 'WAREHOUSE', 'PROCUREMENT_MANAGER'].includes(request.profile.role)) throw new ForbiddenException();
    const parsed = z.object({ note: z.string().trim().max(2000).optional() }).safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return prisma.$transaction(async tx => {
      const order = await tx.procurementRecord.findUnique({ where: { id }, include: { lines: true } });
      if (!order || order.type !== 'orders') throw new NotFoundException('Purchase order not found');
      if (!approvedOrders.includes(order.status) || !order.lines.length) throw new ConflictException('Approved purchase order with line items required');
      const receipts = await tx.receipt.findMany({ where: { recordId: id, accepted: true, returned: false } });
      const complete = order.lines.every(line => receipts.filter(item => item.lineId === line.id).reduce((sum, item) => sum + Number(item.quantity), 0) >= Number(line.quantity) - 0.0001);
      if (!complete) throw new ConflictException('All ordered quantities must be accepted before issuing BAST');
      const existing = await tx.receiptCertificate.findUnique({ where: { recordId: id } });
      if (existing) throw new ConflictException('BAST already issued for this order');
      const certificate = await tx.receiptCertificate.create({ data: { recordId: id, number: `BAST-${new Date().getFullYear()}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`, note: parsed.data.note, issuedById: request.profile.id } });
      await tx.auditLog.create({ data: { actorId: request.profile.id, action: 'ISSUE_BAST', entity: 'receiptCertificate', entityId: certificate.id, after: { orderId: id } } });
      return certificate;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  @Post('orders/:id/receipts')
  async receive(@Req() request: AuthRequest, @Param('id') id: string, @Body() body: unknown) {
    if (!['SUPER_ADMIN', 'WAREHOUSE'].includes(request.profile.role)) throw new ForbiddenException();
    const parsed = receiptInput.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return prisma.$transaction(async tx => {
      const order = await tx.procurementRecord.findUnique({ where: { id }, include: { lines: true } });
      if (!order || order.type !== 'orders') throw new NotFoundException('Purchase order not found');
      if (!approvedOrders.includes(order.status)) throw new ConflictException('Approved purchase order required');
      const line = order.lines.find(item => item.id === parsed.data.lineId);
      if (!line) throw new BadRequestException('Line does not belong to this purchase order');
      const previous = await tx.receipt.aggregate({ where: { lineId: line.id, accepted: true, returned: false }, _sum: { quantity: true } });
      if (parsed.data.accepted && line.quantity.minus(previous._sum.quantity ?? 0).lt(parsed.data.quantity)) throw new ConflictException('Accepted quantity exceeds ordered quantity');
      const receipt = await tx.receipt.create({ data: { recordId: id, lineId: line.id, quantity: parsed.data.quantity, accepted: parsed.data.accepted, discrepancy: parsed.data.discrepancy, trackingNumber: parsed.data.trackingNumber, deliveredAt: parsed.data.deliveredAt } });
      await tx.auditLog.create({ data: { actorId: request.profile.id, action: parsed.data.accepted ? 'RECEIVE_GOODS' : 'REJECT_GOODS', entity: 'receipt', entityId: receipt.id, after: { orderId: id, lineId: line.id, quantity: parsed.data.quantity } } });
      return receipt;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  @Post('orders/:id/receipts/:receiptId/return')
  async returnReceipt(@Req() request: AuthRequest, @Param('id') id: string, @Param('receiptId') receiptId: string, @Body() body: unknown) {
    if (!['SUPER_ADMIN', 'WAREHOUSE', 'PROCUREMENT_MANAGER'].includes(request.profile.role)) throw new ForbiddenException();
    const parsed = z.object({ reason: z.string().trim().min(3).max(2000) }).safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    await this.order(request, id);
    return prisma.$transaction(async tx => {
      const receipt = await tx.receipt.findFirst({ where: { id: receiptId, recordId: id, accepted: true, returned: false } });
      if (!receipt) throw new ConflictException('Accepted receipt not found or already returned');
      const certificate = await tx.receiptCertificate.findUnique({ where: { recordId: id }, select: { id: true } });
      if (certificate) throw new ConflictException('Issued BAST prevents returning accepted goods without a certificate correction workflow');
      const financiallyMatched = await tx.invoice.count({ where: { recordId: id, status: { in: ['IN_REVIEW', 'APPROVED', 'PAID'] } } });
      if (financiallyMatched) throw new ConflictException('Receipts tied to verified or paid invoices cannot be returned without a financial correction workflow');
      const updated = await tx.receipt.update({ where: { id: receipt.id }, data: { returned: true, returnReason: parsed.data.reason, returnedAt: new Date(), returnedById: request.profile.id } });
      await tx.auditLog.create({ data: { actorId: request.profile.id, action: 'RETURN_GOODS', entity: 'receipt', entityId: receipt.id, after: { orderId: id, reason: parsed.data.reason, quantity: String(receipt.quantity) } } });
      return updated;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  @Get('invoices')
  invoices(@Req() request: AuthRequest) {
    if (!can(request.profile.role, 'invoices', 'read')) throw new ForbiddenException();
    return prisma.invoice.findMany({ where: request.profile.role === 'VENDOR' ? { record: { vendorId: request.profile.vendorId ?? '00000000-0000-0000-0000-000000000000', status: { in: ['ACTIVE', 'COMPLETED'] } } } : {}, include: { record: { select: { number: true, title: true, vendorId: true } } }, orderBy: [{ createdAt: 'desc' }, { id: 'asc' }] });
  }

  @Post('invoices')
  async createInvoice(@Req() request: AuthRequest, @Body() body: unknown) {
    if (!['SUPER_ADMIN', 'VENDOR', 'FINANCE'].includes(request.profile.role)) throw new ForbiddenException();
    const parsed = invoiceInput.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    await this.order(request, parsed.data.orderId);
    return prisma.$transaction(async tx => {
      const order = await tx.procurementRecord.findUnique({ where: { id: parsed.data.orderId } });
      if (!order || order.type !== 'orders' || !approvedOrders.includes(order.status)) throw new ConflictException('Approved purchase order required');
      if (request.profile.role === 'VENDOR' && (!request.profile.vendorId || order.vendorId !== request.profile.vendorId)) throw new ForbiddenException();
      if (!order.amount || order.amount.lt(parsed.data.amount)) throw new BadRequestException('Invoice exceeds purchase order value');
      const previous = await tx.invoice.aggregate({ where: { recordId: order.id, status: { not: 'CANCELLED' } }, _sum: { amount: true } });
      if (order.amount.minus(previous._sum.amount ?? 0).lt(parsed.data.amount))
        throw new ConflictException('Combined invoices exceed purchase order value');
      const invoice = await tx.invoice.create({ data: { recordId: order.id, number: parsed.data.number, amount: parsed.data.amount, dueAt: parsed.data.dueAt } });
      await tx.auditLog.create({ data: { actorId: request.profile.id, action: 'SUBMIT_INVOICE', entity: 'invoice', entityId: invoice.id, after: { orderId: order.id, amount: parsed.data.amount } } });
      return invoice;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }).catch(error => {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')
        throw new ConflictException('Invoice number already in use');
      throw error;
    });
  }

  @Get('invoices/:id')
  async invoice(@Req() request: AuthRequest, @Param('id') id: string) {
    if (!can(request.profile.role, 'invoices', 'read')) throw new ForbiddenException();
    const invoice = await prisma.invoice.findUnique({ where: { id }, include: { record: { include: { lines: true } } } });
    if (!invoice) throw new NotFoundException();
    await this.order(request, invoice.recordId);
    const history = await prisma.auditLog.findMany({ where: { entity: 'invoice', entityId: id }, orderBy: { createdAt: 'desc' }, select: { id: true, action: true, after: true, createdAt: true } });
    return { ...invoice, history };
  }

  @Post('invoices/:id/verify')
  async verifyInvoice(@Req() request: AuthRequest, @Param('id') id: string) {
    if (!['SUPER_ADMIN', 'FINANCE'].includes(request.profile.role)) throw new ForbiddenException();
    return prisma.$transaction(async tx => {
      const invoice = await tx.invoice.findUnique({ where: { id }, include: { record: { include: { lines: true } }, documents: true } });
      if (!invoice) throw new NotFoundException();
      if (invoice.status !== 'SUBMITTED') throw new ConflictException('Invoice is not awaiting verification');
      if (!invoice.documents.some(document => document.purpose === 'INVOICE')) throw new BadRequestException('Invoice document required');
      const order = invoice.record;
      if (!approvedOrders.includes(order.status)) throw new ConflictException('Purchase order is not approved');
      const received = await tx.receipt.groupBy({ by: ['lineId'], where: { recordId: order.id, accepted: true, returned: false }, _sum: { quantity: true } });
      // Prorate line discounts and round once at the invoice currency scale.
      const receivedValue = order.lines.reduce((total, line) => {
        const accepted = received.find(item => item.lineId === line.id)?._sum.quantity;
        if (!accepted || line.quantity.lte(0)) return total;
        const quantity = Prisma.Decimal.min(line.quantity, accepted);
        const gross = quantity.mul(line.unitPrice).mul(line.taxRate.div(100).plus(1));
        return total.plus(gross.minus(line.discount.mul(quantity).div(line.quantity)));
      }, new Prisma.Decimal(0)).toDecimalPlaces(2);
      const previous = await tx.invoice.aggregate({ where: { recordId: order.id, status: { in: ['IN_REVIEW', 'APPROVED', 'PAID'] }, id: { not: id } }, _sum: { amount: true } });
      const cumulative = invoice.amount.plus(previous._sum.amount ?? 0);
      if (!order.amount || cumulative.gt(order.amount) || cumulative.gt(receivedValue)) throw new ConflictException('Three-way match failed: invoiced value exceeds accepted receipts or PO');
      const updated = await tx.invoice.update({ where: { id, status: 'SUBMITTED' }, data: { status: 'IN_REVIEW', verifiedAt: new Date(), verifiedById: request.profile.id } });
      await tx.auditLog.create({ data: { actorId: request.profile.id, action: 'VERIFY_INVOICE', entity: 'invoice', entityId: id, after: { receivedValue: receivedValue.toString(), amount: String(updated.amount) } } });
      return updated;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  @Post('invoices/:id/approve')
  async approveInvoice(@Req() request: AuthRequest, @Param('id') id: string) {
    if (!['SUPER_ADMIN', 'FINANCE', 'MANAGEMENT'].includes(request.profile.role)) throw new ForbiddenException();
    return prisma.$transaction(async tx => {
      const invoice = await tx.invoice.findUnique({ where: { id } });
      if (!invoice) throw new NotFoundException('Invoice not found');
      if (invoice.status !== 'IN_REVIEW') throw new ConflictException('Verified invoice required');
      const updated = await tx.invoice.update({ where: { id, status: 'IN_REVIEW' }, data: { status: 'APPROVED', approvedAt: new Date(), approvedById: request.profile.id } });
      await tx.auditLog.create({ data: { actorId: request.profile.id, action: 'APPROVE_INVOICE', entity: 'invoice', entityId: id } });
      return updated;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }

  @Post('invoices/:id/paid')
  async markPaid(@Req() request: AuthRequest, @Param('id') id: string, @Body() body: unknown) {
    if (!['SUPER_ADMIN', 'FINANCE'].includes(request.profile.role)) throw new ForbiddenException();
    const parsed = z.object({ paymentReference: z.string().trim().min(3).max(200) }).safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return prisma.$transaction(async tx => {
      const invoice = await tx.invoice.findUnique({ where: { id }, include: { documents: true } });
      if (!invoice) throw new NotFoundException('Invoice not found');
      if (invoice.status !== 'APPROVED') throw new ConflictException('Approved invoice required');
      if (!invoice.documents.some(document => document.purpose === 'PAYMENT_PROOF')) throw new BadRequestException('Payment proof required');
      const order = await tx.procurementRecord.findUnique({ where: { id: invoice.recordId } });
      if (!order) throw new NotFoundException('Purchase order not found');
      if (order.type !== 'orders' || !approvedOrders.includes(order.status) || !order.budgetId || order.reservedAmount.lt(invoice.amount)) throw new ConflictException('Approved purchase order budget commitment is insufficient');
      const budget = await tx.budget.findUnique({ where: { id: order.budgetId } });
      if (!budget || budget.committed.lt(invoice.amount)) throw new ConflictException('Budget commitment is insufficient');
      await tx.procurementRecord.update({ where: { id: order.id }, data: { reservedAmount: { decrement: invoice.amount } } });
      await tx.budget.update({ where: { id: order.budgetId }, data: { committed: { decrement: invoice.amount }, spent: { increment: invoice.amount } } });
      const updated = await tx.invoice.update({ where: { id, status: 'APPROVED' }, data: { status: 'PAID', paymentReference: parsed.data.paymentReference, paidAt: new Date() } });
      await tx.auditLog.create({ data: { actorId: request.profile.id, action: 'MARK_INVOICE_PAID', entity: 'invoice', entityId: id, after: { reference: parsed.data.paymentReference } } });
      return updated;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }
}
