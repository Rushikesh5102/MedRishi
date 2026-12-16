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
import type { AuthTokenResponse, PlatformJwtPayload, PlatformRoleCode } from '@medrishi/types';
import type { LoginInput } from '@medrishi/validation';
import { APP_CONFIG } from '../config/app-config.module.js';
import { PrismaService } from '../prisma/prisma.module.js';
import { RedisService } from '../redis/redis.module.js';
import { CryptoService } from '../crypto/crypto.module.js';
import { AuditService } from '../audit/audit.module.js';

export interface RequestMeta {
  correlationId: string;
  ipAddress?: string;
  userAgent?: string;
}

@Injectable()
export class PlatformAuthService {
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
  ): Promise<{ tokens: AuthTokenResponse; refreshToken: string; user: { id: string; email: string; fullName: string; role: PlatformRoleCode; mfaEnabled: boolean } }> {
    const user = await this.prisma.client.platformUser.findUnique({
      where: { email: input.email },
    });

    if (!user) {
      await this.audit.record({
        actorDomain: 'PLATFORM',
        action: 'PLATFORM_AUTH_LOGIN_FAILED',
        resourceType: 'platform_user',
        correlationId: meta.correlationId,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: { email: input.email, reason: 'USER_NOT_FOUND' },
      });
      throw new UnauthorizedException({ code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' });
    }

    if (user.status !== 'ACTIVE') {
      await this.audit.record({
        actorDomain: 'PLATFORM',
        actorUserId: user.id,
        action: 'PLATFORM_AUTH_LOGIN_BLOCKED',
        resourceType: 'platform_user',
        resourceId: user.id,
        correlationId: meta.correlationId,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: { reason: 'USER_SUSPENDED' },
      });
      throw new ForbiddenException({ code: 'ACCOUNT_SUSPENDED', message: 'Platform account is suspended' });
    }

    if (user.lockedUntil && user.lockedUntil > new Date()) {
      throw new ForbiddenException({
        code: 'ACCOUNT_LOCKED',
        message: `Account locked due to repeated failed logins until ${user.lockedUntil.toISOString()}`,
      });
    }

    const passwordValid = await this.crypto.verifyPassword(user.passwordHash, input.password);
    if (!passwordValid) {
      const nextAttempts = user.failedLoginAttempts + 1;
      const shouldLock = nextAttempts >= this.config.AUTH_MAX_FAILED_ATTEMPTS;
      await this.prisma.client.platformUser.update({
        where: { id: user.id },
        data: {
          failedLoginAttempts: nextAttempts,
          lockedUntil: shouldLock
            ? new Date(Date.now() + this.config.AUTH_LOCKOUT_MINUTES * 60_000)
            : null,
        },
      });
      await this.audit.record({
        actorDomain: 'PLATFORM',
        actorUserId: user.id,
        action: 'PLATFORM_AUTH_LOGIN_FAILED',
        resourceType: 'platform_user',
        resourceId: user.id,
        correlationId: meta.correlationId,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: { reason: 'BAD_PASSWORD', attempts: nextAttempts, locked: shouldLock },
      });
      throw new UnauthorizedException({ code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' });
    }

    let mfaVerified = false;
    if (user.mfaEnabled) {
      if (!input.totpCode || !user.mfaSecretEncrypted) {
        throw new UnauthorizedException({
          code: 'MFA_REQUIRED',
          message: 'TOTP verification code required',
        });
      }
      const secret = this.crypto.decryptField(user.mfaSecretEncrypted);
      if (!this.crypto.verifyTotpCode(secret, input.totpCode)) {
        await this.audit.record({
          actorDomain: 'PLATFORM',
          actorUserId: user.id,
          action: 'PLATFORM_AUTH_MFA_FAILED',
          resourceType: 'platform_user',
          resourceId: user.id,
          correlationId: meta.correlationId,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        });
        throw new UnauthorizedException({ code: 'INVALID_MFA_CODE', message: 'Invalid TOTP code' });
      }
      mfaVerified = true;
    }

    const sessionId = generateUuidV7();
    const familyId = generateUuidV7();
    const refreshToken = this.crypto.generateOpaqueToken(48);
    const refreshTokenHash = this.crypto.sha256Hex(refreshToken);

    await this.prisma.client.$transaction([
      this.prisma.client.platformUser.update({
        where: { id: user.id },
        data: { failedLoginAttempts: 0, lockedUntil: null, lastLoginAt: new Date() },
      }),
      this.prisma.client.platformSession.create({
        data: {
          id: sessionId,
          userId: user.id,
          familyId,
          refreshTokenHash,
          ipAddress: meta.ipAddress ?? null,
          userAgent: meta.userAgent?.slice(0, 512) ?? null,
          expiresAt: new Date(Date.now() + this.config.JWT_REFRESH_TTL_SECONDS * 1000),
        },
      }),
    ]);

    const accessToken = this.signAccessToken({
      sub: user.id,
      sid: sessionId,
      email: user.email,
      role: user.role as PlatformRoleCode,
      aud: 'medrishi-platform',
      iss: 'medrishi-auth',
      mfaVerified,
    });

    await this.audit.record({
      actorDomain: 'PLATFORM',
      actorUserId: user.id,
      action: 'PLATFORM_AUTH_LOGIN_SUCCESS',
      resourceType: 'platform_session',
      resourceId: sessionId,
      correlationId: meta.correlationId,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      metadata: { role: user.role, mfaVerified },
    });

    return {
      tokens: { accessToken, expiresInSeconds: this.config.JWT_ACCESS_TTL_SECONDS },
      refreshToken,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role as PlatformRoleCode,
        mfaEnabled: user.mfaEnabled,
      },
    };
  }

  async refresh(
    rawRefreshToken: string,
    meta: RequestMeta,
  ): Promise<{ tokens: AuthTokenResponse; refreshToken: string }> {
    const tokenHash = this.crypto.sha256Hex(rawRefreshToken);
    const existing = await this.prisma.client.platformSession.findUnique({
      where: { refreshTokenHash: tokenHash },
      include: { user: true },
    });

    if (!existing) {
      throw new UnauthorizedException({ code: 'INVALID_REFRESH_TOKEN', message: 'Invalid refresh token' });
    }

    if (existing.revokedAt) {
      // Refresh token reuse detected — revoke entire token family immediately
      await this.prisma.client.platformSession.updateMany({
        where: { familyId: existing.familyId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await this.redis.client.setex(
        `revoked:platform:session:${existing.id}`,
        this.config.JWT_ACCESS_TTL_SECONDS,
        '1',
      );
      await this.audit.record({
        actorDomain: 'PLATFORM',
        actorUserId: existing.userId,
        action: 'PLATFORM_REFRESH_REUSE_DETECTED',
        resourceType: 'platform_session',
        resourceId: existing.id,
        correlationId: meta.correlationId,
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
        metadata: { familyId: existing.familyId },
      });
      throw new UnauthorizedException({ code: 'TOKEN_REUSE_DETECTED', message: 'Session revoked for security' });
    }

    if (existing.expiresAt <= new Date() || existing.user.status !== 'ACTIVE') {
      throw new UnauthorizedException({ code: 'SESSION_EXPIRED', message: 'Refresh session expired' });
    }

    const nextSessionId = generateUuidV7();
    const nextRefreshToken = this.crypto.generateOpaqueToken(48);
    const nextHash = this.crypto.sha256Hex(nextRefreshToken);

    await this.prisma.client.$transaction([
      this.prisma.client.platformSession.update({
        where: { id: existing.id },
        data: { revokedAt: new Date() },
      }),
      this.prisma.client.platformSession.create({
        data: {
          id: nextSessionId,
          userId: existing.userId,
          familyId: existing.familyId,
          refreshTokenHash: nextHash,
          ipAddress: meta.ipAddress ?? null,
          userAgent: meta.userAgent?.slice(0, 512) ?? null,
          expiresAt: new Date(Date.now() + this.config.JWT_REFRESH_TTL_SECONDS * 1000),
        },
      }),
    ]);

    await this.redis.client.setex(
      `revoked:platform:session:${existing.id}`,
      this.config.JWT_ACCESS_TTL_SECONDS,
      '1',
    );

    const accessToken = this.signAccessToken({
      sub: existing.user.id,
      sid: nextSessionId,
      email: existing.user.email,
      role: existing.user.role as PlatformRoleCode,
      aud: 'medrishi-platform',
      iss: 'medrishi-auth',
      mfaVerified: existing.user.mfaEnabled,
    });

    return {
      tokens: { accessToken, expiresInSeconds: this.config.JWT_ACCESS_TTL_SECONDS },
      refreshToken: nextRefreshToken,
    };
  }

  async logout(sessionId: string, userId: string, meta: RequestMeta): Promise<void> {
    await this.prisma.client.platformSession.updateMany({
      where: { id: sessionId, userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await this.redis.client.setex(
      `revoked:platform:session:${sessionId}`,
      this.config.JWT_ACCESS_TTL_SECONDS,
      '1',
    );
    await this.audit.record({
      actorDomain: 'PLATFORM',
      actorUserId: userId,
      action: 'PLATFORM_AUTH_LOGOUT',
      resourceType: 'platform_session',
      resourceId: sessionId,
      correlationId: meta.correlationId,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });
  }

  async setupMfa(userId: string): Promise<{ secret: string; otpauthUri: string }> {
    const user = await this.prisma.client.platformUser.findUnique({ where: { id: userId } });
    if (!user) throw new UnauthorizedException();
    if (user.mfaEnabled) {
      throw new ConflictException({ code: 'MFA_ALREADY_ENABLED', message: 'MFA is already enabled' });
    }
    const secret = this.crypto.generateTotpSecret();
    await this.prisma.client.platformUser.update({
      where: { id: userId },
      data: { mfaSecretEncrypted: this.crypto.encryptField(secret) },
    });
    const label = encodeURIComponent(`MedRishi Platform:${user.email}`);
    return {
      secret,
      otpauthUri: `otpauth://totp/${label}?secret=${secret}&issuer=MedRishi%20Platform`,
    };
  }

  async enableMfa(userId: string, code: string, meta: RequestMeta): Promise<{ mfaEnabled: true }> {
    const user = await this.prisma.client.platformUser.findUnique({ where: { id: userId } });
    if (!user?.mfaSecretEncrypted) {
      throw new BadRequestException({ code: 'MFA_NOT_INITIALIZED', message: 'Call MFA setup first' });
    }
    const secret = this.crypto.decryptField(user.mfaSecretEncrypted);
    if (!this.crypto.verifyTotpCode(secret, code)) {
      throw new BadRequestException({ code: 'INVALID_MFA_CODE', message: 'Invalid TOTP code' });
    }
    await this.prisma.client.platformUser.update({
      where: { id: userId },
      data: { mfaEnabled: true },
    });
    await this.audit.record({
      actorDomain: 'PLATFORM',
      actorUserId: userId,
      action: 'PLATFORM_MFA_ENABLED',
      resourceType: 'platform_user',
      resourceId: userId,
      correlationId: meta.correlationId,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });
    return { mfaEnabled: true };
  }

  private signAccessToken(payload: PlatformJwtPayload): string {
    return jwt.sign(payload, this.config.PLATFORM_JWT_ACCESS_SECRET, {
      expiresIn: this.config.JWT_ACCESS_TTL_SECONDS,
      algorithm: 'HS256',
    });
  }
}
