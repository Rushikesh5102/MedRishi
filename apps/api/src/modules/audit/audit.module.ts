import { Global, Injectable, Module } from '@nestjs/common';
import { Prisma } from '@medrishi/db';
import { generateUuidV7 } from '@medrishi/shared';
import { PrismaService } from '../prisma/prisma.module.js';

const SENSITIVE_KEY_PATTERN = /(password|token|secret|authorization|cookie|mfaSecret|hash)/i;

function sanitizeMetadata(input: unknown): Prisma.InputJsonValue {
  if (input === null || input === undefined) return {};
  if (Array.isArray(input)) {
    return input.map((item) => sanitizeMetadata(item)) as Prisma.InputJsonValue;
  }
  if (typeof input === 'object') {
    const clean: Record<string, Prisma.InputJsonValue> = {};
    for (const [key, value] of Object.entries(input as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        clean[key] = '[REDACTED]';
      } else if (value !== undefined) {
        clean[key] = sanitizeMetadata(value);
      }
    }
    return clean;
  }
  if (typeof input === 'string' || typeof input === 'number' || typeof input === 'boolean') {
    return input;
  }
  return String(input);
}

export interface RecordAuditParams {
  actorDomain: 'PLATFORM' | 'TENANT' | 'SYSTEM';
  actorUserId?: string | null;
  organizationId?: string | null;
  branchId?: string | null;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  correlationId: string;
  ipAddress?: string | null;
  userAgent?: string | null;
  metadata?: Record<string, unknown>;
}

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async record(params: RecordAuditParams, tx?: Prisma.TransactionClient): Promise<void> {
    const data = {
      id: generateUuidV7(),
      actorDomain: params.actorDomain,
      actorUserId: params.actorUserId ?? null,
      organizationId: params.organizationId ?? null,
      branchId: params.branchId ?? null,
      action: params.action,
      resourceType: params.resourceType,
      resourceId: params.resourceId ?? null,
      correlationId: params.correlationId,
      ipAddress: params.ipAddress ?? null,
      userAgent: params.userAgent ? params.userAgent.slice(0, 512) : null,
      metadataJson: sanitizeMetadata(params.metadata ?? {}),
    };

    if (tx) {
      await tx.auditEvent.create({ data });
      return;
    }

    if (params.actorDomain === 'PLATFORM') {
      await this.prisma.withPlatformAuditScope((scopedTx) =>
        scopedTx.auditEvent.create({ data }),
      );
      return;
    }

    if (params.actorDomain === 'TENANT' && params.organizationId) {
      await this.prisma.withTenant(params.organizationId, (scopedTx) =>
        scopedTx.auditEvent.create({ data }),
      );
      return;
    }

    await this.prisma.withSystemAuditInsert((scopedTx) =>
      scopedTx.auditEvent.create({ data }),
    );
  }
}

@Global()
@Module({
  providers: [AuditService],
  exports: [AuditService],
})
export class AuditModule {}
