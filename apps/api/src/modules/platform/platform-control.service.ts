import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { DEFAULT_CHART_OF_ACCOUNTS, DEFAULT_PHARMACY_ROLES, generateUuidV7 } from '@medrishi/shared';
import type {
  CreateOrganizationInput,
  CreatePlatformUserInput,
  UpdateOrganizationStatusInput,
} from '@medrishi/validation';
import { PrismaService } from '../prisma/prisma.module.js';
import { RedisService } from '../redis/redis.module.js';
import { CryptoService } from '../crypto/crypto.module.js';
import { AuditService } from '../audit/audit.module.js';
import type { RequestMeta } from './platform-auth.service.js';

interface OrgSummaryRow {
  id: string;
  name: string;
  legal_entity_name: string;
  slug: string;
  pan: string | null;
  status: string;
  plan_code: string;
  gst_aato_tier: string;
  subscription_status: string;
  trial_ends_at: Date | null;
  branch_count: bigint;
  employee_count: bigint;
  created_at: Date;
  updated_at: Date;
}

interface BranchMetaRow {
  id: string;
  code: string;
  name: string;
  state_code: string;
  city: string;
  is_active: boolean;
  created_at: Date;
}

@Injectable()
export class PlatformControlService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly crypto: CryptoService,
    private readonly audit: AuditService,
  ) {}

  async getDashboardOverview() {
    const [orgs, platformUsersCount, recentPlatformAudits] = await Promise.all([
      this.prisma.client.$queryRaw<OrgSummaryRow[]>`
        SELECT * FROM platform.list_organizations_summary(NULL, NULL, 100, 0)
      `,
      this.prisma.client.platformUser.count(),
      this.prisma.withPlatformAuditScope((tx) =>
        tx.auditEvent.count(),
      ),
    ]);

    let postgresUp = false;
    let redisUp = false;
    try {
      await this.prisma.client.$queryRaw`SELECT 1`;
      postgresUp = true;
    } catch {
      postgresUp = false;
    }
    try {
      redisUp = await this.redis.ping();
    } catch {
      redisUp = false;
    }

    const totalBranches = orgs.reduce((acc, o) => acc + Number(o.branch_count), 0);
    const totalEmployees = orgs.reduce((acc, o) => acc + Number(o.employee_count), 0);

    return {
      metrics: {
        totalOrganizations: orgs.length,
        activeOrganizations: orgs.filter((o) => o.status === 'ACTIVE').length,
        trialOrganizations: orgs.filter((o) => o.status === 'TRIAL').length,
        suspendedOrganizations: orgs.filter((o) => o.status === 'SUSPENDED').length,
        totalBranches,
        totalEmployees,
        platformUsersCount,
        platformAuditEventsCount: recentPlatformAudits,
      },
      systemHealth: {
        postgres: postgresUp ? 'UP' : 'DOWN',
        redis: redisUp ? 'UP' : 'DOWN',
        uptimeSeconds: Math.floor(process.uptime()),
      },
    };
  }

  async listOrganizations(params: { status?: string; search?: string; page: number; limit: number }) {
    const offset = (params.page - 1) * params.limit;
    const statusParam = params.status || null;
    const searchParam = params.search || null;

    const [rows, countRows] = await Promise.all([
      this.prisma.client.$queryRaw<OrgSummaryRow[]>`
        SELECT * FROM platform.list_organizations_summary(${statusParam}, ${searchParam}, ${params.limit}, ${offset})
      `,
      this.prisma.client.$queryRaw<Array<{ count_organizations_summary: bigint }>>`
        SELECT platform.count_organizations_summary(${statusParam}, ${searchParam})
      `,
    ]);

    const total = Number(countRows[0]?.count_organizations_summary ?? 0n);

    return {
      items: rows.map((r) => ({
        id: r.id,
        name: r.name,
        legalEntityName: r.legal_entity_name,
        slug: r.slug,
        pan: r.pan,
        status: r.status,
        planCode: r.plan_code,
        gstAatoTier: r.gst_aato_tier,
        subscriptionStatus: r.subscription_status,
        trialEndsAt: r.trial_ends_at?.toISOString() ?? null,
        branchCount: Number(r.branch_count),
        employeeCount: Number(r.employee_count),
        createdAt: r.created_at.toISOString(),
        updatedAt: r.updated_at.toISOString(),
      })),
      __pagination: { total, page: params.page, limit: params.limit },
    };
  }

  async getOrganizationDetails(orgId: string) {
    const rows = await this.prisma.client.$queryRaw<OrgSummaryRow[]>`
      SELECT * FROM platform.list_organizations_summary(NULL, NULL, 100, 0)
      WHERE id = ${orgId}::uuid
    `;
    const org = rows[0];
    if (!org) {
      throw new NotFoundException({ code: 'ORGANIZATION_NOT_FOUND', message: 'Organization not found' });
    }

    const branches = await this.prisma.client.$queryRaw<BranchMetaRow[]>`
      SELECT * FROM platform.list_organization_branches_meta(${orgId}::uuid)
    `;

    return {
      id: org.id,
      name: org.name,
      legalEntityName: org.legal_entity_name,
      slug: org.slug,
      pan: org.pan,
      status: org.status,
      planCode: org.plan_code,
      gstAatoTier: org.gst_aato_tier,
      subscriptionStatus: org.subscription_status,
      trialEndsAt: org.trial_ends_at?.toISOString() ?? null,
      branchCount: Number(org.branch_count),
      employeeCount: Number(org.employee_count),
      createdAt: org.created_at.toISOString(),
      branches: branches.map((b) => ({
        id: b.id,
        code: b.code,
        name: b.name,
        stateCode: b.state_code,
        city: b.city,
        isActive: b.is_active,
        createdAt: b.created_at.toISOString(),
      })),
      privacyNotice:
        'Employee PII, customer records, prescriptions, and financial ledgers are isolated and inaccessible from the Developer Control Center.',
    };
  }

  async createOrganization(input: CreateOrganizationInput, actorUserId: string, meta: RequestMeta) {
    // Check slug/email uniqueness via security-definer lookup
    const existingUser = await this.prisma.client.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM tenant.auth_lookup_user_by_email(${input.ownerUser.email})
    `;
    if (existingUser.length > 0) {
      throw new ConflictException({ code: 'EMAIL_EXISTS', message: 'Owner email is already registered' });
    }

    const orgId = generateUuidV7();
    const branchId = generateUuidV7();
    const ownerUserId = generateUuidV7();
    const ownerPasswordHash = await this.crypto.hashPassword(input.ownerUser.password);

    try {
      await this.prisma.withTenant(orgId, async (tx) => {
        await tx.organization.create({
          data: {
            id: orgId,
            name: input.name,
            legalEntityName: input.legalEntityName,
            slug: input.slug,
            pan: input.pan ?? null,
            status: 'ACTIVE',
            planCode: input.planCode,
            gstAatoTier: input.gstAatoTier,
            subscriptionStatus: 'ACTIVE',
          },
        });

        await tx.branch.create({
          data: {
            id: branchId,
            organizationId: orgId,
            code: input.initialBranch.code,
            name: input.initialBranch.name,
            gstin: input.initialBranch.gstin ?? null,
            stateCode: input.initialBranch.stateCode,
            city: input.initialBranch.city,
            addressLine1: input.initialBranch.addressLine1,
            pincode: input.initialBranch.pincode,
            isActive: true,
          },
        });

        await tx.posTerminal.create({
          data: {
            id: generateUuidV7(),
            organizationId: orgId,
            branchId,
            terminalCode: 'T01',
            name: 'Counter Terminal 1',
            isActive: true,
          },
        });

        await tx.accountingAccount.createMany({
          data: DEFAULT_CHART_OF_ACCOUNTS.map((a) => ({
            id: generateUuidV7(),
            organizationId: orgId,
            code: a.code,
            name: a.name,
            accountType: a.accountType,
            isSystem: true,
          })),
        });

        let ownerRoleId = '';
        for (const roleDef of DEFAULT_PHARMACY_ROLES) {
          const roleId = generateUuidV7();
          if (roleDef.code === 'OWNER') ownerRoleId = roleId;
          await tx.role.create({
            data: {
              id: roleId,
              organizationId: orgId,
              code: roleDef.code,
              name: roleDef.name,
              description: roleDef.description,
              isSystem: true,
            },
          });
          await tx.rolePermission.createMany({
            data: roleDef.permissions.map((permissionKey) => ({
              id: generateUuidV7(),
              organizationId: orgId,
              roleId,
              permissionKey,
            })),
          });
        }

        await tx.tenantUser.create({
          data: {
            id: ownerUserId,
            organizationId: orgId,
            email: input.ownerUser.email,
            fullName: input.ownerUser.fullName,
            passwordHash: ownerPasswordHash,
            status: 'ACTIVE',
            branchAccessScope: 'ALL_BRANCHES',
          },
        });

        await tx.userBranchRole.create({
          data: {
            id: generateUuidV7(),
            organizationId: orgId,
            userId: ownerUserId,
            roleId: ownerRoleId,
            branchId: null,
          },
        });
      });
    } catch (err: unknown) {
      if (err && typeof err === 'object' && 'code' in err && (err as { code: string }).code === 'P2002') {
        throw new ConflictException({ code: 'SLUG_OR_EMAIL_CONFLICT', message: 'Organization slug already exists' });
      }
      throw err;
    }

    await this.audit.record({
      actorDomain: 'PLATFORM',
      actorUserId,
      organizationId: orgId,
      branchId,
      action: 'PLATFORM_ORGANIZATION_PROVISIONED',
      resourceType: 'organization',
      resourceId: orgId,
      correlationId: meta.correlationId,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      metadata: { slug: input.slug, planCode: input.planCode, initialBranchCode: input.initialBranch.code },
    });

    return this.getOrganizationDetails(orgId);
  }

  async updateOrganizationStatus(
    orgId: string,
    input: UpdateOrganizationStatusInput,
    actorUserId: string,
    meta: RequestMeta,
  ) {
    const updated = await this.prisma.client.$queryRaw<
      Array<{ id: string; status: string; updated_at: Date }>
    >`
      SELECT * FROM platform.update_organization_status(${orgId}::uuid, ${input.status}::tenant."OrganizationStatus")
    `;

    const row = updated[0];
    if (!row) {
      throw new NotFoundException({ code: 'ORGANIZATION_NOT_FOUND', message: 'Organization not found' });
    }

    await this.audit.record({
      actorDomain: 'PLATFORM',
      actorUserId,
      organizationId: orgId,
      action: 'PLATFORM_ORGANIZATION_STATUS_UPDATED',
      resourceType: 'organization',
      resourceId: orgId,
      correlationId: meta.correlationId,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      metadata: { newStatus: input.status, reason: input.reason },
    });

    return {
      id: row.id,
      status: row.status,
      updatedAt: row.updated_at.toISOString(),
    };
  }

  async listPlatformUsers() {
    const users = await this.prisma.client.platformUser.findMany({
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        status: true,
        mfaEnabled: true,
        lastLoginAt: true,
        createdAt: true,
      },
    });
    return users;
  }

  async createPlatformUser(input: CreatePlatformUserInput, actorUserId: string, meta: RequestMeta) {
    const existing = await this.prisma.client.platformUser.findUnique({ where: { email: input.email } });
    if (existing) {
      throw new ConflictException({ code: 'EMAIL_EXISTS', message: 'Platform user email already exists' });
    }

    const created = await this.prisma.client.platformUser.create({
      data: {
        id: generateUuidV7(),
        email: input.email,
        fullName: input.fullName,
        passwordHash: await this.crypto.hashPassword(input.password),
        role: input.role,
        status: 'ACTIVE',
      },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        status: true,
        mfaEnabled: true,
        createdAt: true,
      },
    });

    await this.audit.record({
      actorDomain: 'PLATFORM',
      actorUserId,
      action: 'PLATFORM_USER_CREATED',
      resourceType: 'platform_user',
      resourceId: created.id,
      correlationId: meta.correlationId,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      metadata: { role: created.role },
    });

    return created;
  }

  async listAuditLogs(params: { page: number; limit: number; action?: string; resourceType?: string }) {
    const skip = (params.page - 1) * params.limit;
    const where = {
      ...(params.action ? { action: params.action } : {}),
      ...(params.resourceType ? { resourceType: params.resourceType } : {}),
    };

    const [items, total] = await this.prisma.withPlatformAuditScope(async (tx) =>
      Promise.all([
        tx.auditEvent.findMany({
          where,
          orderBy: { createdAt: 'desc' },
          skip,
          take: params.limit,
        }),
        tx.auditEvent.count({ where }),
      ]),
    );

    return {
      items,
      __pagination: { total, page: params.page, limit: params.limit },
    };
  }
}
