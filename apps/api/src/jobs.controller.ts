import { Controller, Get, Headers, UnauthorizedException } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { timingSafeEqual } from 'node:crypto';
import { prisma } from '@eproc/database';
import { deadlineBand } from './deadlines';

@ApiExcludeController()
@Controller('jobs')
export class JobsController {
  private async deliverEmail() {
    const apiKey = process.env.RESEND_API_KEY;
    const from = process.env.EMAIL_FROM;
    if (!apiKey || !from) return { configured: false, sent: 0, failed: 0 };
    const stale = new Date(Date.now() - 15 * 60 * 1000);
    const pending = await prisma.notification.findMany({
      where: { emailSentAt: null, OR: [{ emailClaimedAt: null }, { emailClaimedAt: { lt: stale } }] },
      orderBy: { createdAt: 'asc' }, take: 5,
    });
    let sent = 0;
    let failed = 0;
    await Promise.all(pending.map(async item => {
      const claimedAt = new Date();
      const claim = await prisma.notification.updateMany({ where: {
        id: item.id, emailSentAt: null,
        OR: [{ emailClaimedAt: null }, { emailClaimedAt: { lt: stale } }],
      }, data: { emailClaimedAt: claimedAt } });
      if (!claim.count) return;
      try {
        const user = await prisma.userProfile.findUnique({ where: { id: item.userId }, select: { email: true, active: true } });
        if (!user?.active) {
          await prisma.notification.update({ where: { id: item.id }, data: { emailSentAt: new Date(), emailError: 'Recipient inactive or missing' } });
          return;
        }
        const response = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json', 'Idempotency-Key': item.id },
          body: JSON.stringify({ from, to: [user.email], subject: item.title, text: item.message }),
          signal: AbortSignal.timeout(10000),
        });
        if (!response.ok) throw new Error(`Email provider returned HTTP ${response.status}`);
        await prisma.notification.update({ where: { id: item.id }, data: { emailSentAt: new Date(), emailError: null } });
        sent++;
      } catch (cause) {
        failed++;
        const message = cause instanceof Error ? cause.message.slice(0, 500) : 'Email delivery failed';
        await prisma.notification.update({ where: { id: item.id }, data: { emailClaimedAt: null, emailError: message } });
      }
    }));
    return { configured: true, sent, failed };
  }

  @Get('deadlines')
  async deadlines(@Headers('authorization') authorization?: string) {
    const secret = process.env.CRON_SECRET;
    const supplied = authorization?.replace(/^Bearer /i, '') ?? '';
    if (!secret || !supplied || Buffer.byteLength(secret) !== Buffer.byteLength(supplied) || !timingSafeEqual(Buffer.from(secret), Buffer.from(supplied))) throw new UnauthorizedException();
    const now = new Date();
    const upper = new Date(now.getTime() + 31 * 24 * 60 * 60 * 1000);
    const lower = new Date(now.getTime() - 31 * 24 * 60 * 60 * 1000);
    const [contracts, invoices, documents, staff] = await prisma.$transaction([
      prisma.procurementRecord.findMany({ where: { type: 'contracts', status: 'ACTIVE', dueAt: { gte: lower, lte: upper } }, select: { id: true, number: true, dueAt: true, vendorId: true } }),
      prisma.invoice.findMany({ where: { status: { in: ['SUBMITTED', 'IN_REVIEW', 'APPROVED'] }, dueAt: { gte: lower, lte: upper } }, include: { record: { select: { vendorId: true } } } }),
      prisma.document.findMany({ where: { vendorId: { not: null }, expiresAt: { gte: lower, lte: upper } }, select: { id: true, name: true, expiresAt: true, vendorId: true } }),
      prisma.userProfile.findMany({ where: { active: true, role: { in: ['LEGAL', 'PROCUREMENT_MANAGER', 'FINANCE', 'PROCUREMENT_OFFICER', 'VENDOR'] } }, select: { id: true, role: true, vendorId: true } }),
    ]);
    const notices: { userId: string; title: string; message: string; dedupeKey: string }[] = [];
    const append = (kind: string, id: string, title: string, dueAt: Date | null, vendorId: string | null, roles: string[]) => {
      if (!dueAt) return;
      const band = deadlineBand(dueAt, now);
      if (!band) return;
      for (const user of staff) if (roles.includes(user.role) || (user.role === 'VENDOR' && user.vendorId === vendorId)) notices.push({ userId: user.id, title: `${title} deadline`, message: `${title} is ${band === 'overdue' ? 'overdue' : `due within ${band} day(s)`}.`, dedupeKey: `${kind}:${id}:${band}:${user.id}` });
    };
    for (const item of contracts) append('contract', item.id, `Contract ${item.number}`, item.dueAt, item.vendorId, ['LEGAL', 'PROCUREMENT_MANAGER']);
    for (const item of invoices) append('invoice', item.id, `Invoice ${item.number}`, item.dueAt, item.record.vendorId, ['FINANCE']);
    for (const item of documents) append('document', item.id, `Document ${item.name}`, item.expiresAt, item.vendorId, ['PROCUREMENT_OFFICER']);
    if (notices.length) await prisma.notification.createMany({ data: notices, skipDuplicates: true });
    const email = await this.deliverEmail();
    return { evaluated: contracts.length + invoices.length + documents.length, noticesConsidered: notices.length, email };
  }
}
