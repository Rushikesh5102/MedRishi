import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import jwt from 'jsonwebtoken';
import type { Request } from 'express';
import type { AppEnvConfig } from '@medrishi/config';
import type { PlatformJwtPayload, PlatformRoleCode } from '@medrishi/types';
import { APP_CONFIG } from '../config/app-config.module.js';
import { PrismaService } from '../prisma/prisma.module.js';
import { RedisService } from '../redis/redis.module.js';

export const PLATFORM_ROLES_KEY = 'platform_roles';
export const RequirePlatformRoles = (...roles: PlatformRoleCode[]) =>
  SetMetadata(PLATFORM_ROLES_KEY, roles);

export interface PlatformRequest extends Request {
  platformUser?: PlatformJwtPayload;
  correlationId?: string;
}

@Injectable()
export class PlatformJwtGuard implements CanActivate {
  constructor(
    @Inject(APP_CONFIG) private readonly config: AppEnvConfig,
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<PlatformRequest>();
    const authHeader = req.header('authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      throw new UnauthorizedException({ code: 'MISSING_TOKEN', message: 'Platform bearer token required' });
    }
    const token = authHeader.slice(7).trim();

    let payload: PlatformJwtPayload;
    try {
      payload = jwt.verify(token, this.config.PLATFORM_JWT_ACCESS_SECRET, {
        audience: 'medrishi-platform',
        issuer: 'medrishi-auth',
        algorithms: ['HS256'],
      }) as PlatformJwtPayload;
    } catch {
      throw new UnauthorizedException({ code: 'INVALID_TOKEN', message: 'Invalid or expired platform token' });
    }

    const revoked = await this.redis.client.get(`revoked:platform:session:${payload.sid}`);
    if (revoked) {
      throw new UnauthorizedException({ code: 'SESSION_REVOKED', message: 'Platform session revoked' });
    }

    const session = await this.prisma.client.platformSession.findUnique({
      where: { id: payload.sid },
      include: { user: { select: { status: true, role: true } } },
    });

    if (!session || session.revokedAt || session.expiresAt <= new Date() || session.user.status !== 'ACTIVE') {
      throw new UnauthorizedException({ code: 'SESSION_INACTIVE', message: 'Platform session is inactive' });
    }

    req.platformUser = { ...payload, role: session.user.role as PlatformRoleCode };
    return true;
  }
}

@Injectable()
export class PlatformRoleGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<PlatformRoleCode[] | undefined>(PLATFORM_ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required || required.length === 0) return true;

    const req = context.switchToHttp().getRequest<PlatformRequest>();
    if (!req.platformUser || !required.includes(req.platformUser.role)) {
      throw new ForbiddenException({
        code: 'PLATFORM_FORBIDDEN',
        message: 'Insufficient platform operator privileges',
      });
    }
    return true;
  }
}
