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
import type { PermissionKey, TenantJwtPayload, TenantSessionProfile } from '@medrishi/types';
import { APP_CONFIG } from '../config/app-config.module.js';
import { PrismaService } from '../prisma/prisma.module.js';
import { RedisService } from '../redis/redis.module.js';
import { AuditService } from '../audit/audit.module.js';
import { TenantAuthService } from './tenant-auth.service.js';

export const REQUIRED_PERMISSIONS_KEY = 'required_permissions';
export const REQUIRE_BRANCH_SCOPE_KEY = 'require_branch_scope';

export const RequirePermissions = (...permissions: PermissionKey[]) =>
  SetMetadata(REQUIRED_PERMISSIONS_KEY, permissions);

export const RequireBranchScope = () => SetMetadata(REQUIRE_BRANCH_SCOPE_KEY, true);

export interface TenantRequest extends Request {
  tenantAuth?: TenantJwtPayload;
  tenantProfile?: TenantSessionProfile;
  activeBranchId?: string | null;
  correlationId?: string;
}

@Injectable()
export class TenantContextGuard implements CanActivate {
  constructor(
    @Inject(APP_CONFIG) private readonly config: AppEnvConfig,
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly audit: AuditService,
    private readonly tenantAuthService: TenantAuthService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<TenantRequest>();
    const authHeader = req.header('authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      throw new UnauthorizedException({ code: 'MISSING_TOKEN', message: 'Bearer token required' });
    }
    const token = authHeader.slice(7).trim();

    let payload: TenantJwtPayload;
    try {
      payload = jwt.verify(token, this.config.TENANT_JWT_ACCESS_SECRET, {
        audience: 'medrishi-app',
        issuer: 'medrishi-auth',
        algorithms: ['HS256'],
      }) as TenantJwtPayload;
    } catch {
      throw new UnauthorizedException({ code: 'INVALID_TOKEN', message: 'Invalid or expired access token' });
    }

    // Explicitly reject any attempt by a client to spoof a different organization via header
    const spoofHeader = req.header('x-organization-id');
    if (spoofHeader && spoofHeader !== payload.orgId) {
      await this.audit.record({
        actorDomain: 'TENANT',
        actorUserId: payload.sub,
        organizationId: payload.orgId,
        action: 'SECURITY_CROSS_TENANT_SPOOF_ATTEMPT',
        resourceType: 'organization',
        resourceId: spoofHeader,
        correlationId: req.correlationId ?? 'unknown',
        ipAddress: req.ip,
        userAgent: req.header('user-agent'),
        metadata: { claimedOrgId: spoofHeader, authenticatedOrgId: payload.orgId },
      });
      throw new ForbiddenException({
        code: 'TENANT_ISOLATION_VIOLATION',
        message: 'Cross-tenant access denied',
      });
    }

    const revoked = await this.redis.client.get(`revoked:tenant:session:${payload.sid}`);
    if (revoked) {
      throw new UnauthorizedException({ code: 'SESSION_REVOKED', message: 'Session has been revoked' });
    }

    const sessionValid = await this.prisma.withTenant(payload.orgId, async (tx) => {
      const session = await tx.tenantSession.findUnique({
        where: { id: payload.sid },
        include: {
          user: { select: { status: true } },
          organization: { select: { status: true } },
        },
      });
      if (
        !session ||
        session.revokedAt ||
        session.expiresAt <= new Date() ||
        session.user.status !== 'ACTIVE' ||
        session.organization.status === 'SUSPENDED'
      ) {
        return false;
      }
      return true;
    });

    if (!sessionValid) {
      throw new UnauthorizedException({ code: 'SESSION_INACTIVE', message: 'Session is inactive or suspended' });
    }

    const profile = await this.tenantAuthService.buildSessionProfile(payload.orgId, payload.sub);
    req.tenantAuth = payload;
    req.tenantProfile = profile;
    return true;
  }
}

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly audit: AuditService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const required = this.reflector.getAllAndOverride<PermissionKey[] | undefined>(REQUIRED_PERMISSIONS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required || required.length === 0) return true;

    const req = context.switchToHttp().getRequest<TenantRequest>();
    const profile = req.tenantProfile;
    if (!profile) {
      throw new UnauthorizedException({ code: 'UNAUTHENTICATED', message: 'Tenant context missing' });
    }

    const missing = required.filter((perm) => !profile.permissions.includes(perm));
    if (missing.length > 0) {
      await this.audit.record({
        actorDomain: 'TENANT',
        actorUserId: profile.userId,
        organizationId: profile.organizationId,
        action: 'SECURITY_RBAC_PERMISSION_DENIED',
        resourceType: 'endpoint',
        resourceId: `${req.method} ${req.path}`,
        correlationId: req.correlationId ?? 'unknown',
        ipAddress: req.ip,
        userAgent: req.header('user-agent'),
        metadata: { missingPermissions: missing },
      });
      throw new ForbiddenException({
        code: 'PERMISSION_DENIED',
        message: `Missing required permissions: ${missing.join(', ')}`,
      });
    }
    return true;
  }
}

@Injectable()
export class BranchAccessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly audit: AuditService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<TenantRequest>();
    const profile = req.tenantProfile;
    if (!profile) {
      throw new UnauthorizedException({ code: 'UNAUTHENTICATED', message: 'Tenant context missing' });
    }

    const requireScope = this.reflector.getAllAndOverride<boolean | undefined>(REQUIRE_BRANCH_SCOPE_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    const requestedBranchId =
      (req.params?.branchId as string | undefined) || req.header('x-branch-id') || null;

    if (requireScope && !requestedBranchId) {
      throw new ForbiddenException({
        code: 'BRANCH_CONTEXT_REQUIRED',
        message: 'Active X-Branch-Id header or branchId parameter is required',
      });
    }

    if (requestedBranchId) {
      const allowed = profile.allowedBranchIds.includes(requestedBranchId);
      if (!allowed) {
        await this.audit.record({
          actorDomain: 'TENANT',
          actorUserId: profile.userId,
          organizationId: profile.organizationId,
          branchId: requestedBranchId,
          action: 'SECURITY_BRANCH_ACCESS_DENIED',
          resourceType: 'branch',
          resourceId: requestedBranchId,
          correlationId: req.correlationId ?? 'unknown',
          ipAddress: req.ip,
          userAgent: req.header('user-agent'),
          metadata: { branchAccessScope: profile.branchAccessScope },
        });
        throw new ForbiddenException({
          code: 'BRANCH_ACCESS_DENIED',
          message: 'Access to the requested branch is not authorized',
        });
      }
      req.activeBranchId = requestedBranchId;
    } else {
      req.activeBranchId = profile.allowedBranchIds[0] ?? null;
    }

    return true;
  }
}
