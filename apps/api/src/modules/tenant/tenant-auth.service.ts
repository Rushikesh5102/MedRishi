import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import jwt from 'jsonwebtoken';
import type { AppEnvConfig } from '@medrishi/config';
import { generateUuidV7 } from '@medrishi/shared';
import type {
  AuthTokenResponse,
  BranchAccessScope,
  BranchSummaryDto,
  EffectiveBranchRoleDto,
  OrganizationStatus,
  PermissionKey,
  SystemRoleCode,
  TenantJwtPayload,
  TenantSessionProfile,
} from '@medrishi/types';
import type { LoginInput } from '@medrishi/validation';
import { APP_CONFIG } from '../config/app-config.module.js';
import { PrismaService } from '../prisma/prisma.module.js';
import { RedisService } from '../redis/redis.module.js';
import { CryptoService } from '../crypto/crypto.module.js';
import { AuditService } from '../audit/audit.module.js';
import type { RequestMeta } from '../platform/platform-auth.service.js';

interface LookupUserRow {
  id: string;
  organization_id: string;
  email: string;
  full_name: string;
  password_hash: string;
  status: string;
  branch_access_scope: BranchAccessScope;
  mfa_enabled: boolean;
  failed_login_attempts: number;
  locked_until: Date | null;
  organization_status: OrganizationStatus;
  organization_name: string;
}

interface LookupSessionRow {
  id: string;
  organization_id: string;
  user_id: string;
  family_id: string;
  expires_at: Date;
  revoked_at: Date | null;
}

@Injectable()
export class TenantAuthService {
  constructor(
    @Inject(APP_CONFIG) private readonly config: AppEnvConfig,
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly crypto: CryptoService,
    private readonly audit: AuditService,
  ) {}

  async login(
    input: LoginInput,
    meta: RequestMeta,
  ): Promise<{ tokens: AuthTokenResponse; refreshToken: string; profile: TenantSessionProfile }> {
    const rows = await this.prisma.client.$queryRaw<LookupUserRow[]>`
      SELECT * FROM tenant.auth_lookup_user_by_email(${input.email})
    `;
    const user = rows[0];

    if (!user) {
      await this.audit.record({
        actorDomain: 'SYSTEM',
        action: 'TENANT_AUTH_LOGIN_FAILED',
        resourceType: 'tenant_user',
        correlationId: meta.correlationId,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: { email: input.email, reason: 'USER_NOT_FOUND' },
      });
      throw new UnauthorizedException({ code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' });
    }

    if (user.organization_status === 'SUSPENDED') {
      await this.audit.record({
        actorDomain: 'TENANT',
        actorUserId: user.id,
        organizationId: user.organization_id,
        action: 'TENANT_AUTH_LOGIN_BLOCKED',
        resourceType: 'organization',
        resourceId: user.organization_id,
        correlationId: meta.correlationId,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: { reason: 'ORGANIZATION_SUSPENDED' },
      });
      throw new ForbiddenException({
        code: 'ORGANIZATION_SUSPENDED',
        message: 'Pharmacy organization is currently suspended',
      });
    }

    if (user.status !== 'ACTIVE') {
      throw new ForbiddenException({ code: 'ACCOUNT_INACTIVE', message: 'Employee account is inactive or locked' });
    }

    if (user.locked_until && user.locked_until > new Date()) {
      throw new ForbiddenException({
        code: 'ACCOUNT_LOCKED',
        message: `Account locked until ${user.locked_until.toISOString()}`,
      });
    }

    const passwordValid = await this.crypto.verifyPassword(user.password_hash, input.password);
    if (!passwordValid) {
      const nextAttempts = user.failed_login_attempts + 1;
      const shouldLock = nextAttempts >= this.config.AUTH_MAX_FAILED_ATTEMPTS;

      await this.prisma.withTenant(user.organization_id, async (tx) => {
        await tx.tenantUser.update({
          where: { id: user.id },
          data: {
            failedLoginAttempts: nextAttempts,
            lockedUntil: shouldLock
              ? new Date(Date.now() + this.config.AUTH_LOCKOUT_MINUTES * 60_000)
              : null,
          },
        });
        await this.audit.record(
          {
            actorDomain: 'TENANT',
            actorUserId: user.id,
            organizationId: user.organization_id,
            action: 'TENANT_AUTH_LOGIN_FAILED',
            resourceType: 'tenant_user',
            resourceId: user.id,
            correlationId: meta.correlationId,
            ipAddress: meta.ipAddress,
            userAgent: meta.userAgent,
            metadata: { reason: 'BAD_PASSWORD', attempts: nextAttempts, locked: shouldLock },
          },
          tx,
        );
      });

      throw new UnauthorizedException({ code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' });
    }

    let mfaVerified = false;
    if (user.mfa_enabled) {
      if (!input.totpCode) {
        throw new UnauthorizedException({ code: 'MFA_REQUIRED', message: 'TOTP verification code required' });
      }
      const fullUser = await this.prisma.withTenant(user.organization_id, (tx) =>
        tx.tenantUser.findUnique({ where: { id: user.id }, select: { mfaSecretEncrypted: true } }),
      );
      if (!fullUser?.mfaSecretEncrypted) {
        throw new UnauthorizedException({ code: 'MFA_MISCONFIGURED', message: 'MFA configuration error' });
      }
      const secret = this.crypto.decryptField(fullUser.mfaSecretEncrypted);
      if (!this.crypto.verifyTotpCode(secret, input.totpCode)) {
        throw new UnauthorizedException({ code: 'INVALID_MFA_CODE', message: 'Invalid TOTP code' });
      }
      mfaVerified = true;
    }

    const sessionId = generateUuidV7();
    const familyId = generateUuidV7();
    const refreshToken = this.crypto.generateOpaqueToken(48);
    const refreshTokenHash = this.crypto.sha256Hex(refreshToken);

    await this.prisma.withTenant(user.organization_id, async (tx) => {
      await tx.tenantUser.update({
        where: { id: user.id },
        data: { failedLoginAttempts: 0, lockedUntil: null, lastLoginAt: new Date() },
      });
      await tx.tenantSession.create({
        data: {
          id: sessionId,
          organizationId: user.organization_id,
          userId: user.id,
          familyId,
          refreshTokenHash,
          ipAddress: meta.ipAddress ?? null,
          userAgent: meta.userAgent?.slice(0, 512) ?? null,
          expiresAt: new Date(Date.now() + this.config.JWT_REFRESH_TTL_SECONDS * 1000),
        },
      });
      await this.audit.record(
        {
          actorDomain: 'TENANT',
          actorUserId: user.id,
          organizationId: user.organization_id,
          action: 'TENANT_AUTH_LOGIN_SUCCESS',
          resourceType: 'tenant_session',
          resourceId: sessionId,
          correlationId: meta.correlationId,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: { mfaVerified },
        },
        tx,
      );
    });

    const accessToken = this.signAccessToken({
      sub: user.id,
      sid: sessionId,
      orgId: user.organization_id,
      email: user.email,
      branchAccessScope: user.branch_access_scope,
      aud: 'medrishi-app',
      iss: 'medrishi-auth',
      mfaVerified,
    });

    const profile = await this.buildSessionProfile(user.organization_id, user.id);
    return {
      tokens: { accessToken, expiresInSeconds: this.config.JWT_ACCESS_TTL_SECONDS },
      refreshToken,
      profile,
    };
  }

  async refresh(
    rawRefreshToken: string,
    meta: RequestMeta,
  ): Promise<{ tokens: AuthTokenResponse; refreshToken: string }> {
    const tokenHash = this.crypto.sha256Hex(rawRefreshToken);
    const rows = await this.prisma.client.$queryRaw<LookupSessionRow[]>`
      SELECT * FROM tenant.auth_lookup_session_by_hash(${tokenHash})
    `;
    const existing = rows[0];

    if (!existing) {
      throw new UnauthorizedException({ code: 'INVALID_REFRESH_TOKEN', message: 'Invalid refresh token' });
    }

    if (existing.revoked_at) {
      await this.prisma.withTenant(existing.organization_id, async (tx) => {
        await tx.tenantSession.updateMany({
          where: { familyId: existing.family_id, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        await this.audit.record(
          {
            actorDomain: 'TENANT',
            actorUserId: existing.user_id,
            organizationId: existing.organization_id,
            action: 'TENANT_REFRESH_REUSE_DETECTED',
            resourceType: 'tenant_session',
            resourceId: existing.id,
            correlationId: meta.correlationId,
            ipAddress: meta.ipAddress,
            userAgent: meta.userAgent,
            metadata: { familyId: existing.family_id },
          },
          tx,
        );
      });
      await this.redis.client.setex(
        `revoked:tenant:session:${existing.id}`,
        this.config.JWT_ACCESS_TTL_SECONDS,
        '1',
      );
      throw new UnauthorizedException({ code: 'TOKEN_REUSE_DETECTED', message: 'Session revoked for security' });
    }

    if (existing.expires_at <= new Date()) {
      throw new UnauthorizedException({ code: 'SESSION_EXPIRED', message: 'Refresh session expired' });
    }

    const nextSessionId = generateUuidV7();
    const nextRefreshToken = this.crypto.generateOpaqueToken(48);
    const nextHash = this.crypto.sha256Hex(nextRefreshToken);

    const userRecord = await this.prisma.withTenant(existing.organization_id, async (tx) => {
      const user = await tx.tenantUser.findUnique({
        where: { id: existing.user_id },
        include: { organization: { select: { status: true } } },
      });
      if (!user || user.status !== 'ACTIVE' || user.organization.status === 'SUSPENDED') {
        throw new ForbiddenException({ code: 'ACCOUNT_OR_ORG_INACTIVE', message: 'Account or organization inactive' });
      }
      await tx.tenantSession.update({
        where: { id: existing.id },
        data: { revokedAt: new Date() },
      });
      await tx.tenantSession.create({
        data: {
          id: nextSessionId,
          organizationId: existing.organization_id,
          userId: existing.user_id,
          familyId: existing.family_id,
          refreshTokenHash: nextHash,
          ipAddress: meta.ipAddress ?? null,
          userAgent: meta.userAgent?.slice(0, 512) ?? null,
          expiresAt: new Date(Date.now() + this.config.JWT_REFRESH_TTL_SECONDS * 1000),
        },
      });
      return user;
    });

    await this.redis.client.setex(
      `revoked:tenant:session:${existing.id}`,
      this.config.JWT_ACCESS_TTL_SECONDS,
      '1',
    );

    const accessToken = this.signAccessToken({
      sub: userRecord.id,
      sid: nextSessionId,
      orgId: userRecord.organizationId,
      email: userRecord.email,
      branchAccessScope: userRecord.branchAccessScope as BranchAccessScope,
      aud: 'medrishi-app',
      iss: 'medrishi-auth',
      mfaVerified: userRecord.mfaEnabled,
    });

    return {
      tokens: { accessToken, expiresInSeconds: this.config.JWT_ACCESS_TTL_SECONDS },
      refreshToken: nextRefreshToken,
    };
  }

  async logout(sessionId: string, userId: string, orgId: string, meta: RequestMeta): Promise<void> {
    await this.prisma.withTenant(orgId, async (tx) => {
      await tx.tenantSession.updateMany({
        where: { id: sessionId, userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await this.audit.record(
        {
          actorDomain: 'TENANT',
          actorUserId: userId,
          organizationId: orgId,
          action: 'TENANT_AUTH_LOGOUT',
          resourceType: 'tenant_session',
          resourceId: sessionId,
          correlationId: meta.correlationId,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
        tx,
      );
    });
    await this.redis.client.setex(`revoked:tenant:session:${sessionId}`, this.config.JWT_ACCESS_TTL_SECONDS, '1');
  }

  async buildSessionProfile(organizationId: string, userId: string): Promise<TenantSessionProfile> {
    return this.prisma.withTenant(organizationId, async (tx) => {
      const user = await tx.tenantUser.findUniqueOrThrow({
        where: { id: userId },
        include: {
          organization: true,
          branchRoles: {
            include: {
              branch: true,
              role: {
                include: {
                  rolePermissions: true,
                },
              },
            },
          },
          permissionOverrides: true,
        },
      });

      const allBranches = await tx.branch.findMany({
        where: { organizationId, isActive: true },
        orderBy: { createdAt: 'asc' },
      });

      const permSet = new Set<PermissionKey>();
      const roleDtos: EffectiveBranchRoleDto[] = [];
      const assignedBranchSet = new Set<string>();

      for (const ubr of user.branchRoles) {
        roleDtos.push({
          branchId: ubr.branchId,
          branchCode: ubr.branch?.code ?? null,
          branchName: ubr.branch?.name ?? null,
          roleId: ubr.role.id,
          roleCode: ubr.role.code as SystemRoleCode,
          roleName: ubr.role.name,
        });
        if (ubr.branchId) {
          assignedBranchSet.add(ubr.branchId);
        }
        for (const rp of ubr.role.rolePermissions) {
          permSet.add(rp.permissionKey as PermissionKey);
        }
      }

      for (const ov of user.permissionOverrides) {
        if (ov.effect === 'GRANT') {
          permSet.add(ov.permissionKey as PermissionKey);
        } else if (ov.effect === 'DENY') {
          permSet.delete(ov.permissionKey as PermissionKey);
        }
      }

      const scope = user.branchAccessScope as BranchAccessScope;
      const accessibleBranches: BranchSummaryDto[] =
        scope === 'ALL_BRANCHES'
          ? allBranches.map((b) => ({
              id: b.id,
              code: b.code,
              name: b.name,
              gstin: b.gstin,
              stateCode: b.stateCode,
              city: b.city,
              isActive: b.isActive,
            }))
          : allBranches
              .filter((b) => assignedBranchSet.has(b.id))
              .map((b) => ({
                id: b.id,
                code: b.code,
                name: b.name,
                gstin: b.gstin,
                stateCode: b.stateCode,
                city: b.city,
                isActive: b.isActive,
              }));

      return {
        userId: user.id,
        organizationId: user.organizationId,
        organizationName: user.organization.name,
        organizationStatus: user.organization.status as OrganizationStatus,
        email: user.email,
        fullName: user.fullName,
        branchAccessScope: scope,
        roles: roleDtos,
        allowedBranchIds: accessibleBranches.map((b) => b.id),
        permissions: Array.from(permSet),
        branches: accessibleBranches,
      };
    });
  }

  async setupMfa(organizationId: string, userId: string): Promise<{ secret: string; otpauthUri: string }> {
    return this.prisma.withTenant(organizationId, async (tx) => {
      const user = await tx.tenantUser.findUniqueOrThrow({ where: { id: userId } });
      if (user.mfaEnabled) {
        throw new ConflictException({ code: 'MFA_ALREADY_ENABLED', message: 'MFA already enabled' });
      }
      const secret = this.crypto.generateTotpSecret();
      await tx.tenantUser.update({
        where: { id: userId },
        data: { mfaSecretEncrypted: this.crypto.encryptField(secret) },
      });
      const label = encodeURIComponent(`MedRishi Pharmacy:${user.email}`);
      return {
        secret,
        otpauthUri: `otpauth://totp/${label}?secret=${secret}&issuer=MedRishi%20Pharmacy`,
      };
    });
  }

  async enableMfa(organizationId: string, userId: string, code: string, meta: RequestMeta) {
    return this.prisma.withTenant(organizationId, async (tx) => {
      const user = await tx.tenantUser.findUniqueOrThrow({ where: { id: userId } });
      if (!user.mfaSecretEncrypted) {
        throw new BadRequestException({ code: 'MFA_NOT_INITIALIZED', message: 'Call MFA setup first' });
      }
      const secret = this.crypto.decryptField(user.mfaSecretEncrypted);
      if (!this.crypto.verifyTotpCode(secret, code)) {
        throw new BadRequestException({ code: 'INVALID_MFA_CODE', message: 'Invalid TOTP code' });
      }
      await tx.tenantUser.update({ where: { id: userId }, data: { mfaEnabled: true } });
      await this.audit.record(
        {
          actorDomain: 'TENANT',
          actorUserId: userId,
          organizationId,
          action: 'TENANT_MFA_ENABLED',
          resourceType: 'tenant_user',
          resourceId: userId,
          correlationId: meta.correlationId,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        },
        tx,
      );
      return { mfaEnabled: true };
    });
  }

  private signAccessToken(payload: TenantJwtPayload): string {
    return jwt.sign(payload, this.config.TENANT_JWT_ACCESS_SECRET, {
      expiresIn: this.config.JWT_ACCESS_TTL_SECONDS,
      algorithm: 'HS256',
    });
  }
}
