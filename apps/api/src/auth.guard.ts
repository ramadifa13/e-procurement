import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
  ForbiddenException,
} from '@nestjs/common';
import { createClient, User } from '@supabase/supabase-js';
import { prisma, UserProfile } from '@eproc/database';
import type { Request } from 'express';

export type AuthRequest = Request & { profile: UserProfile };

export function supabaseAdmin() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new UnauthorizedException('Authentication is not configured');
  return createClient(url, key, { auth: { persistSession: false } });
}

export async function verifiedUser(request: Request): Promise<User> {
  const token = request.headers.authorization?.replace(/^Bearer /i, '');
  if (!token) throw new UnauthorizedException('Bearer token required');
  const { data, error } = await supabaseAdmin().auth.getUser(token);
  if (error || !data.user) throw new UnauthorizedException('Invalid token');
  return data.user;
}

@Injectable()
export class AuthGuard implements CanActivate {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthRequest>();
    const user = await verifiedUser(request);
    const profile = await prisma.userProfile.findUnique({ where: { id: user.id } });
    if (!profile?.active) throw new ForbiddenException('Account is not active');
    request.profile = profile;
    return true;
  }
}
