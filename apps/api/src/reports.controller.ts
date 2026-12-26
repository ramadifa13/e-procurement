import { BadRequestException, Controller, ForbiddenException, Get, Query, Req, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Prisma, prisma } from '@eproc/database';
import { z } from 'zod';
import ExcelJS from 'exceljs';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import type { Response } from 'express';
import { AuthGuard, AuthRequest } from './auth.guard';

const filterSchema = z.object({ from: z.coerce.date().optional(), to: z.coerce.date().optional(), divisionId: z.string().uuid().optional(), categoryId: z.string().uuid().optional(), granularity: z.enum(['day', 'month', 'year']).default('month') });
type Filters = Omit<z.infer<typeof filterSchema>, 'from' | 'to'> & { from: Date; to: Date };
const reportRoles = ['SUPER_ADMIN', 'PROCUREMENT_MANAGER', 'FINANCE', 'MANAGEMENT', 'AUDITOR'];

@ApiTags('reports')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@Controller('reports')
export class ReportsController {
  private check(request: AuthRequest) { if (!reportRoles.includes(request.profile.role)) throw new ForbiddenException(); }
  private filters(query: unknown): Filters {
    const parsed = filterSchema.safeParse(query); if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    const value = parsed.data;
    value.from ??= new Date(new Date().getFullYear(), 0, 1);
    value.to ??= new Date();
    if (typeof (query as Record<string, unknown>)?.to === 'string' && /^\d{4}-\d{2}-\d{2}$/.test((query as Record<string, string>).to)) value.to = new Date(value.to.getTime() + 24 * 60 * 60 * 1000 - 1);
    if (value.to < value.from) throw new BadRequestException('End date must follow start date');
    return value as Filters;
  }
  private where(value: Filters): Prisma.ProcurementRecordWhereInput { return { createdAt: { gte: value.from, lte: value.to }, ...(value.divisionId ? { divisionId: value.divisionId } : {}), ...(value.categoryId ? { categoryId: value.categoryId } : {}) }; }

  @Get('overview')
  async overview(@Req() request: AuthRequest, @Query() query: unknown) {
    this.check(request); const filters = this.filters(query); const where = this.where(filters);
    const sqlFilters = Prisma.sql`"createdAt" >= ${filters.from} AND "createdAt" <= ${filters.to} ${filters.divisionId ? Prisma.sql`AND "divisionId" = ${filters.divisionId}::uuid` : Prisma.empty} ${filters.categoryId ? Prisma.sql`AND "categoryId" = ${filters.categoryId}::uuid` : Prisma.empty}`;
    const [groups, timeline, divisions, categories, budgets, vendorCount, awards] = await Promise.all([
      prisma.procurementRecord.groupBy({ by: ['type', 'status'], where, orderBy: [{ type: 'asc' }, { status: 'asc' }], _count: { id: true }, _sum: { amount: true } }),
      prisma.$queryRaw<{ period: Date; count: bigint; value: Prisma.Decimal }[]>`SELECT DATE_TRUNC(${filters.granularity}, "createdAt") AS period, COUNT(*) AS count, COALESCE(SUM("amount"), 0) AS value FROM "ProcurementRecord" WHERE ${sqlFilters} GROUP BY 1 ORDER BY 1`,
      prisma.procurementRecord.groupBy({ by: ['divisionId'], where, orderBy: { divisionId: 'asc' }, _count: { id: true }, _sum: { amount: true } }),
      prisma.procurementRecord.groupBy({ by: ['categoryId'], where, orderBy: { categoryId: 'asc' }, _count: { id: true }, _sum: { amount: true } }),
      prisma.budget.findMany({ where: { year: { gte: filters.from.getFullYear(), lte: filters.to.getFullYear() }, ...(filters.divisionId ? { divisionId: filters.divisionId } : {}) }, include: { division: true } }),
      prisma.vendor.count({ where: { status: 'APPROVED', active: true, blacklisted: false } }),
      prisma.procurementRecord.findMany({ where: { ...where, type: { in: ['rfqs', 'tenders'] }, status: 'AWARDED' }, select: { id: true, amount: true, vendorId: true, bids: { select: { amount: true, vendorId: true } } } }),
    ]);
    const [divisionNames, categoryNames] = await Promise.all([prisma.division.findMany({ where: { id: { in: divisions.map(item => item.divisionId).filter((id): id is string => !!id) } }, select: { id: true, name: true } }), prisma.category.findMany({ where: { id: { in: categories.map(item => item.categoryId).filter((id): id is string => !!id) } }, select: { id: true, name: true } })]);
    const savings = awards.reduce((sum, award) => sum + (Number(award.amount ?? 0) - Number(award.bids.find(bid => bid.vendorId === award.vendorId)?.amount ?? award.amount ?? 0)), 0);
    return { filters, groups, timeline: timeline.map(item => ({ period: item.period, count: Number(item.count), value: Number(item.value) })), divisions: divisions.map(item => ({ divisionId: item.divisionId, name: divisionNames.find(division => division.id === item.divisionId)?.name ?? 'Unassigned', count: item._count.id, value: Number(item._sum.amount ?? 0) })), categories: categories.map(item => ({ categoryId: item.categoryId, name: categoryNames.find(category => category.id === item.categoryId)?.name ?? 'Unassigned', count: item._count.id, value: Number(item._sum.amount ?? 0) })), budgets, vendorCount, savings };
  }

  @Get('export')
  async export(@Req() request: AuthRequest, @Query() query: Record<string, string>, @Res() response: Response) {
    this.check(request); const filters = this.filters(query); const format = z.enum(['xlsx', 'pdf']).safeParse(query.format);
    if (!format.success) throw new BadRequestException('format must be xlsx or pdf');
    const where = this.where(filters);
    const count = await prisma.procurementRecord.count({ where });
    if (count > 10000) throw new BadRequestException('Export exceeds 10,000 records. Narrow the date or organization filters.');
    await prisma.auditLog.create({ data: { actorId: request.profile.id, action: 'EXPORT_REPORT', entity: 'report', entityId: format.data, after: { format: format.data, from: filters.from.toISOString(), to: filters.to.toISOString(), divisionId: filters.divisionId ?? null, categoryId: filters.categoryId ?? null, count } } });
    const records = await prisma.procurementRecord.findMany({ where, orderBy: { createdAt: 'asc' }, include: { division: true, category: true, vendor: true } });
    const headers = ['Number', 'Module', 'Title', 'Status', 'Amount IDR', 'Division', 'Category', 'Vendor', 'Created'];
    const rows = records.map(item => [item.number, item.type, item.title, item.status, Number(item.amount ?? 0), item.division?.name ?? '', item.category?.name ?? '', item.vendor?.name ?? '', item.createdAt.toISOString().slice(0, 10)]);
    const filename = `procurement-report-${new Date().toISOString().slice(0, 10)}.${format.data}`;
    response.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    response.setHeader('Cache-Control', 'private, no-store');
    if (format.data === 'xlsx') {
      const workbook = new ExcelJS.Workbook(); const sheet = workbook.addWorksheet('Procurement'); sheet.addRow(headers); for (const row of rows) sheet.addRow(row); sheet.getRow(1).font = { bold: true }; sheet.columns.forEach(column => { column.width = 22; });
      const bytes = await workbook.xlsx.writeBuffer(); response.type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet').send(Buffer.from(bytes)); return;
    }
    const pdf = await PDFDocument.create(); const font = await pdf.embedFont(StandardFonts.Helvetica); const bold = await pdf.embedFont(StandardFonts.HelveticaBold); let page = pdf.addPage([842, 595]); let y = 560;
    const newPage = () => { page = pdf.addPage([842, 595]); y = 560; };
    page.drawText('Procurement Report', { x: 36, y, size: 18, font: bold, color: rgb(0.08, 0.13, 0.21) }); y -= 25;
    page.drawText(`${filters.from!.toISOString().slice(0, 10)} to ${filters.to!.toISOString().slice(0, 10)} | ${rows.length} records`, { x: 36, y, size: 9, font }); y -= 25;
    for (const row of rows) {
      if (y < 35) newPage();
      const line = `${String(row[0]).slice(0, 22)}  ${String(row[1]).slice(0, 12)}  ${String(row[2]).slice(0, 35)}  ${String(row[3]).slice(0, 14)}  IDR ${Number(row[4]).toLocaleString('id-ID')}`;
      page.drawText(line.replace(/[^\x20-\x7E]/g, ' '), { x: 36, y, size: 8, font }); y -= 14;
    }
    response.type('application/pdf').send(Buffer.from(await pdf.save()));
  }
}
