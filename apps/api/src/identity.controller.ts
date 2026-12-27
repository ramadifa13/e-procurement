import { BadRequestException, Body, ConflictException, Controller, ForbiddenException, Get, NotFoundException, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Prisma, prisma } from '@eproc/database';
import { z } from 'zod';
import type { Request } from 'express';
import { AuthGuard, AuthRequest, supabaseAdmin, verifiedUser } from './auth.guard';

const staffRoles = z.enum(['REQUESTER', 'PROCUREMENT_OFFICER', 'PROCUREMENT_MANAGER', 'TENDER_COMMITTEE', 'FINANCE', 'WAREHOUSE', 'LEGAL', 'MANAGEMENT', 'AUDITOR']);
const approverRoles = z.union([staffRoles, z.literal('SUPER_ADMIN')]);
const userInput = z.object({ email: z.string().trim().toLowerCase().email(), name: z.string().trim().min(2), role: staffRoles, divisionId: z.string().uuid().optional() }).refine(value => value.role !== 'REQUESTER' || !!value.divisionId, 'Requester requires a division');
const vendorInput = z.object({ name: z.string().trim().min(2), taxId: z.string().trim().min(3).optional(), address: z.string().trim().min(5).optional(), phone: z.string().trim().min(5).optional() });

@ApiTags('identity')
@ApiBearerAuth()
@Controller('identity')
export class IdentityController {
  @Post('vendor-onboard')
  async vendorOnboard(@Req() request: Request, @Body() body: unknown) {
    const authUser = await verifiedUser(request);
    if (!authUser.email) throw new BadRequestException('Verified email required');
    if (!authUser.email_confirmed_at) throw new ForbiddenException('Confirm your email before onboarding');
    const parsed = vendorInput.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    if (await prisma.userProfile.findUnique({ where: { id: authUser.id } })) throw new ConflictException('Profile already exists');
    return prisma.$transaction(async tx => {
      const vendor = await tx.vendor.create({ data: { ...parsed.data, email: authUser.email! } });
      const profile = await tx.userProfile.create({ data: { id: authUser.id, email: authUser.email!, name: parsed.data.name, role: 'VENDOR', vendorId: vendor.id } });
      await tx.auditLog.create({ data: { actorId: profile.id, action: 'VENDOR_REGISTER', entity: 'vendor', entityId: vendor.id, after: { name: vendor.name } } });
      return { vendor, profile };
    });
  }

  @Get('users')
  @UseGuards(AuthGuard)
  users(@Req() request: AuthRequest) {
    if (!['SUPER_ADMIN', 'AUDITOR'].includes(request.profile.role)) throw new ForbiddenException();
    return prisma.userProfile.findMany({ orderBy: [{ createdAt: 'desc' }, { id: 'asc' }], include: { division: true, vendor: true } });
  }

  @Get('approvers/:role')
  @UseGuards(AuthGuard)
  approvers(@Req() request: AuthRequest, @Param('role') raw: string) {
    const role = approverRoles.safeParse(raw);
    if (!role.success) throw new BadRequestException('Unknown approver role');
    if (request.profile.role !== 'SUPER_ADMIN' && request.profile.role !== role.data) throw new ForbiddenException();
    return prisma.userProfile.findMany({ where: { role: role.data, active: true }, select: { id: true, name: true, email: true }, orderBy: { name: 'asc' } });
  }

  @Post('users')
  @UseGuards(AuthGuard)
  async createUser(@Req() request: AuthRequest, @Body() body: unknown) {
    if (request.profile.role !== 'SUPER_ADMIN') throw new ForbiddenException();
    const parsed = userInput.safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    if (await prisma.userProfile.findUnique({ where: { email: parsed.data.email }, select: { id: true } })) throw new ConflictException('User email already exists');
    const { data, error } = await supabaseAdmin().auth.admin.inviteUserByEmail(parsed.data.email, { data: { display_name: parsed.data.name } });
    if (error || !data.user) throw new BadRequestException(error?.message ?? 'Unable to invite user');
    return prisma.$transaction(async tx => {
      const profile = await tx.userProfile.create({ data: { id: data.user!.id, ...parsed.data } });
      await tx.auditLog.create({ data: { actorId: request.profile.id, action: 'CREATE_USER', entity: 'user', entityId: profile.id, after: { role: profile.role, email: profile.email } } });
      return profile;
    });
  }

  @Patch('users/:id')
  @UseGuards(AuthGuard)
  async updateUser(@Req() request: AuthRequest, @Param('id') id: string, @Body() body: unknown) {
    if (request.profile.role !== 'SUPER_ADMIN') throw new ForbiddenException();
    const parsed = z.object({ name: z.string().min(2).optional(), role: staffRoles.optional(), divisionId: z.string().uuid().nullable().optional(), active: z.boolean().optional() }).safeParse(body);
    if (!parsed.success) throw new BadRequestException(parsed.error.flatten());
    return prisma.$transaction(async tx => {
      const current = await tx.userProfile.findUnique({ where: { id } });
      if (!current) throw new NotFoundException('User not found');
      if (current.role === 'SUPER_ADMIN' || id === request.profile.id) throw new ForbiddenException('Cannot modify a super administrator account');
      if (current.role === 'VENDOR' && parsed.data.role) throw new BadRequestException('Vendor roles are linked to vendor profiles');
      const nextDivisionId = parsed.data.divisionId === undefined ? current.divisionId : parsed.data.divisionId;
      if ((parsed.data.role ?? current.role) === 'REQUESTER' && !nextDivisionId) throw new BadRequestException('Requester requires a division');
      const updated = await tx.userProfile.update({ where: { id }, data: parsed.data });
      await tx.auditLog.create({ data: { actorId: request.profile.id, action: 'UPDATE_USER', entity: 'user', entityId: id, before: { role: current.role, active: current.active }, after: { role: updated.role, active: updated.active } } });
      return updated;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  }
}
