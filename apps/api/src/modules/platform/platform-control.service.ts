import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  DEFAULT_CHART_OF_ACCOUNTS,
  DEFAULT_PHARMACY_ROLES,
  PERMISSION_CATALOG,
  generateUuidV7,
} from '@medrishi/shared';
import type { PermissionKey } from '@medrishi/types';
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

export interface PlanLimits {
  planCode: 'STARTER' | 'GROWTH' | 'CHAIN' | 'ENTERPRISE';
  label: string;
  monthlyPriceInr: number | null;
  annualPriceInr: number | null;
  maxBranches: number | null;
  maxUsers: number | null;
  ocrEnabled: boolean;
  aiAssistantEnabled: boolean;
  multiBranchEnabled: boolean;
  customOverridesEnabled: boolean;
}

export const PLAN_LIMITS: Record<PlanLimits['planCode'], PlanLimits> = {
  STARTER: {
    planCode: 'STARTER',
    label: 'Starter',
    monthlyPriceInr: 499,
    annualPriceInr: 4999,
    maxBranches: 1,
    maxUsers: 3,
    ocrEnabled: false,
    aiAssistantEnabled: false,
    multiBranchEnabled: false,
    customOverridesEnabled: false,
  },
  GROWTH: {
    planCode: 'GROWTH',
    label: 'Growth',
    monthlyPriceInr: 999,
    annualPriceInr: 9999,
    maxBranches: 3,
    maxUsers: 15,
    ocrEnabled: true,
    aiAssistantEnabled: true,
    multiBranchEnabled: true,
    customOverridesEnabled: false,
  },
  CHAIN: {
    planCode: 'CHAIN',
    label: 'Chain',
    monthlyPriceInr: 2499,
    annualPriceInr: 24999,
    maxBranches: 15,
    maxUsers: null,
    ocrEnabled: true,
    aiAssistantEnabled: true,
    multiBranchEnabled: true,
    customOverridesEnabled: true,
  },
  ENTERPRISE: {
    planCode: 'ENTERPRISE',
    label: 'Enterprise',
    monthlyPriceInr: null,
    annualPriceInr: null,
    maxBranches: null,
    maxUsers: null,
    ocrEnabled: true,
    aiAssistantEnabled: true,
    multiBranchEnabled: true,
    customOverridesEnabled: true,
  },
};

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
        SELECT * FROM platform.list_organizations_summary(${statusParam}::text, ${searchParam}::text, ${Number(params.limit)}::integer, ${Number(offset)}::integer)
      `,
      this.prisma.client.$queryRaw<Array<{ count_organizations_summary: bigint }>>`
        SELECT platform.count_organizations_summary(${statusParam}::text, ${searchParam}::text)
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

    const planLimits =
      PLAN_LIMITS[org.plan_code as PlanLimits['planCode']] ?? PLAN_LIMITS.STARTER;

    return {
      id: org.id,
      name: org.name,
      legalEntityName: org.legal_entity_name,
      slug: org.slug,
      pan: org.pan,
      status: org.status,
      planCode: org.plan_code,
      planLimits,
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

  async updateOrganizationSubscription(
    orgId: string,
    input: {
      planCode: 'STARTER' | 'GROWTH' | 'CHAIN' | 'ENTERPRISE';
      subscriptionStatus: 'TRIALING' | 'ACTIVE' | 'PAST_DUE' | 'CANCELED';
      trialEndsAt?: string | null;
      reason: string;
    },
    actorUserId: string,
    meta: RequestMeta,
  ) {
    const parsedTrialEnd =
      input.trialEndsAt === undefined
        ? undefined
        : input.trialEndsAt === null || input.trialEndsAt === ''
          ? null
          : new Date(input.trialEndsAt);

    if (parsedTrialEnd instanceof Date && Number.isNaN(parsedTrialEnd.getTime())) {
      throw new BadRequestException({ code: 'INVALID_TRIAL_DATE', message: 'Invalid trial end date' });
    }

    const updated = await this.prisma.withTenant(orgId, async (tx) => {
      const existing = await tx.organization.findUnique({ where: { id: orgId } });
      if (!existing) {
        throw new NotFoundException({ code: 'ORGANIZATION_NOT_FOUND', message: 'Organization not found' });
      }
      return tx.organization.update({
        where: { id: orgId },
        data: {
          planCode: input.planCode,
          subscriptionStatus: input.subscriptionStatus,
          ...(parsedTrialEnd !== undefined ? { trialEndsAt: parsedTrialEnd } : {}),
        },
        select: {
          id: true,
          planCode: true,
          subscriptionStatus: true,
          trialEndsAt: true,
          updatedAt: true,
        },
      });
    });

    await this.audit.record({
      actorDomain: 'PLATFORM',
      actorUserId,
      organizationId: orgId,
      action: 'PLATFORM_ORGANIZATION_SUBSCRIPTION_UPDATED',
      resourceType: 'organization',
      resourceId: orgId,
      correlationId: meta.correlationId,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      metadata: {
        planCode: input.planCode,
        subscriptionStatus: input.subscriptionStatus,
        trialEndsAt: updated.trialEndsAt?.toISOString() ?? null,
        reason: input.reason,
      },
    });

    return {
      id: updated.id,
      planCode: updated.planCode,
      planLimits: PLAN_LIMITS[updated.planCode as PlanLimits['planCode']] ?? PLAN_LIMITS.STARTER,
      subscriptionStatus: updated.subscriptionStatus,
      trialEndsAt: updated.trialEndsAt?.toISOString() ?? null,
      updatedAt: updated.updatedAt.toISOString(),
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

  // --- DEVELOPER PER-PHARMACY CREDENTIAL & ACCESS MANAGEMENT ---

  async listOrganizationRoles(orgId: string) {
    return this.prisma.withTenant(orgId, async (tx) => {
      const roles = await tx.role.findMany({
        where: { organizationId: orgId },
        include: { rolePermissions: { select: { permissionKey: true } } },
        orderBy: [{ isSystem: 'desc' }, { name: 'asc' }],
      });
      return {
        permissionCatalog: PERMISSION_CATALOG,
        roles: roles.map((r) => ({
          id: r.id,
          code: r.code,
          name: r.name,
          description: r.description,
          isSystem: r.isSystem,
          permissions: r.rolePermissions.map((rp) => rp.permissionKey as PermissionKey),
        })),
      };
    });
  }

  async listOrganizationUsers(orgId: string) {
    return this.prisma.withTenant(orgId, async (tx) => {
      const users = await tx.tenantUser.findMany({
        where: { organizationId: orgId },
        include: {
          branchRoles: {
            include: {
              branch: { select: { id: true, code: true, name: true } },
              role: {
                select: {
                  id: true,
                  code: true,
                  name: true,
                  rolePermissions: { select: { permissionKey: true } },
                },
              },
            },
          },
          permissionOverrides: { select: { permissionKey: true, effect: true } },
        },
        orderBy: { createdAt: 'desc' },
      });

      return users.map((u) => {
        const permSet = new Set<string>();
        for (const br of u.branchRoles) {
          for (const rp of br.role.rolePermissions) permSet.add(rp.permissionKey);
        }
        for (const ov of u.permissionOverrides) {
          if (ov.effect === 'GRANT') permSet.add(ov.permissionKey);
          else if (ov.effect === 'DENY') permSet.delete(ov.permissionKey);
        }
        return {
          id: u.id,
          email: u.email,
          fullName: u.fullName,
          status: u.status,
          branchAccessScope: u.branchAccessScope,
          mfaEnabled: u.mfaEnabled,
          pharmacistRegNo: u.pharmacistRegNo,
          lastLoginAt: u.lastLoginAt?.toISOString() ?? null,
          createdAt: u.createdAt.toISOString(),
          roles: u.branchRoles.map((br) => ({
            roleId: br.role.id,
            roleCode: br.role.code,
            roleName: br.role.name,
            branchId: br.branch?.id ?? null,
            branchCode: br.branch?.code ?? null,
            branchName: br.branch?.name ?? null,
          })),
          permissionOverrides: u.permissionOverrides.map((ov) => ({
            permissionKey: ov.permissionKey as PermissionKey,
            effect: ov.effect as 'GRANT' | 'DENY',
          })),
          effectivePermissions: Array.from(permSet).sort() as PermissionKey[],
        };
      });
    });
  }

  async createOrganizationUser(
    orgId: string,
    input: {
      fullName: string;
      email: string;
      password: string;
      roleId: string;
      branchAccessScope: 'ALL_BRANCHES' | 'ASSIGNED_BRANCHES';
      branchIds: string[];
    },
    actorUserId: string,
    meta: RequestMeta,
  ) {
    const existing = await this.prisma.client.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM tenant.auth_lookup_user_by_email(${input.email})
    `;
    if (existing.length > 0) {
      throw new ConflictException({ code: 'EMAIL_EXISTS', message: 'Email is already registered in the platform' });
    }

    const passwordHash = await this.crypto.hashPassword(input.password);
    const userId = generateUuidV7();

    await this.prisma.withTenant(orgId, async (tx) => {
      const org = await tx.organization.findUnique({
        where: { id: orgId },
        select: { planCode: true },
      });
      if (!org) {
        throw new NotFoundException({ code: 'ORGANIZATION_NOT_FOUND', message: 'Organization not found' });
      }
      const limits = PLAN_LIMITS[org.planCode as PlanLimits['planCode']] ?? PLAN_LIMITS.STARTER;
      if (limits.maxUsers !== null) {
        const currentUserCount = await tx.tenantUser.count({ where: { organizationId: orgId } });
        if (currentUserCount >= limits.maxUsers) {
          throw new ForbiddenException({
            code: 'PLAN_USER_LIMIT_REACHED',
            message: `${limits.label} plan allows up to ${limits.maxUsers} staff credential(s). Upgrade the organization plan in Subscription & Status to add more.`,
          });
        }
      }
      const role = await tx.role.findFirst({ where: { id: input.roleId, organizationId: orgId } });
      if (!role) {
        throw new NotFoundException({ code: 'ROLE_NOT_FOUND', message: 'Role not found in this organization' });
      }
      await tx.tenantUser.create({
        data: {
          id: userId,
          organizationId: orgId,
          email: input.email,
          fullName: input.fullName,
          passwordHash,
          status: 'ACTIVE',
          branchAccessScope: input.branchAccessScope,
        },
      });
      if (input.branchAccessScope === 'ALL_BRANCHES' || input.branchIds.length === 0) {
        await tx.userBranchRole.create({
          data: { id: generateUuidV7(), organizationId: orgId, userId, roleId: role.id, branchId: null },
        });
      } else {
        await tx.userBranchRole.createMany({
          data: input.branchIds.map((bId) => ({
            id: generateUuidV7(),
            organizationId: orgId,
            userId,
            roleId: role.id,
            branchId: bId,
          })),
        });
      }
    });

    await this.audit.record({
      actorDomain: 'PLATFORM',
      actorUserId,
      organizationId: orgId,
      action: 'PLATFORM_TENANT_USER_CREATED',
      resourceType: 'tenant_user',
      resourceId: userId,
      correlationId: meta.correlationId,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      metadata: { email: input.email, roleId: input.roleId, branchAccessScope: input.branchAccessScope },
    });

    const list = await this.listOrganizationUsers(orgId);
    return list.find((u) => u.id === userId);
  }

  async updateOrganizationUserStatus(
    orgId: string,
    userId: string,
    status: 'ACTIVE' | 'INACTIVE',
    reason: string,
    actorUserId: string,
    meta: RequestMeta,
  ) {
    await this.prisma.withTenant(orgId, async (tx) => {
      const user = await tx.tenantUser.findFirst({ where: { id: userId, organizationId: orgId } });
      if (!user) {
        throw new NotFoundException({ code: 'TENANT_USER_NOT_FOUND', message: 'Credential not found in organization' });
      }
      await tx.tenantUser.update({
        where: { id: userId },
        data: { status, ...(status === 'INACTIVE' ? { lockedUntil: null } : {}) },
      });
      if (status === 'INACTIVE') {
        const sessions = await tx.tenantSession.findMany({
          where: { userId, organizationId: orgId, revokedAt: null },
          select: { id: true },
        });
        await tx.tenantSession.updateMany({
          where: { userId, organizationId: orgId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        for (const s of sessions) {
          await this.redis.client.set(`revoked:tenant:session:${s.id}`, '1', 'EX', 86400);
        }
      }
    });

    await this.audit.record({
      actorDomain: 'PLATFORM',
      actorUserId,
      organizationId: orgId,
      action: 'PLATFORM_TENANT_USER_STATUS_UPDATED',
      resourceType: 'tenant_user',
      resourceId: userId,
      correlationId: meta.correlationId,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      metadata: { status, reason },
    });

    return { id: userId, status };
  }

  async updateOrganizationUserPermissions(
    orgId: string,
    userId: string,
    overrides: Array<{ permissionKey: PermissionKey; effect: 'GRANT' | 'DENY' }>,
    actorUserId: string,
    meta: RequestMeta,
  ) {
    const validKeys = new Set(PERMISSION_CATALOG.map((p) => p.key));
    for (const ov of overrides) {
      if (!validKeys.has(ov.permissionKey)) {
        throw new BadRequestException({ code: 'INVALID_PERMISSION_KEY', message: `Unknown permission: ${ov.permissionKey}` });
      }
    }

    await this.prisma.withTenant(orgId, async (tx) => {
      const user = await tx.tenantUser.findFirst({ where: { id: userId, organizationId: orgId } });
      if (!user) {
        throw new NotFoundException({ code: 'TENANT_USER_NOT_FOUND', message: 'Credential not found in organization' });
      }
      await tx.userPermissionOverride.deleteMany({ where: { userId, organizationId: orgId } });
      if (overrides.length > 0) {
        await tx.userPermissionOverride.createMany({
          data: overrides.map((ov) => ({
            id: generateUuidV7(),
            organizationId: orgId,
            userId,
            permissionKey: ov.permissionKey,
            effect: ov.effect,
          })),
        });
      }
    });

    await this.audit.record({
      actorDomain: 'PLATFORM',
      actorUserId,
      organizationId: orgId,
      action: 'PLATFORM_TENANT_USER_PERMISSIONS_UPDATED',
      resourceType: 'tenant_user',
      resourceId: userId,
      correlationId: meta.correlationId,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      metadata: { overrideCount: overrides.length },
    });

    const list = await this.listOrganizationUsers(orgId);
    return list.find((u) => u.id === userId);
  }

  async updatePlatformUserRoleStatus(
    userId: string,
    input: { role?: 'SUPER_ADMIN' | 'PLATFORM_ENGINEER' | 'CATALOG_CURATOR' | 'SUPPORT_AUDITED'; status?: 'ACTIVE' | 'SUSPENDED' },
    actorUserId: string,
    meta: RequestMeta,
  ) {
    if (userId === actorUserId && input.status === 'SUSPENDED') {
      throw new BadRequestException({ code: 'SELF_SUSPEND_FORBIDDEN', message: 'You cannot suspend your own operator account' });
    }
    const existing = await this.prisma.client.platformUser.findUnique({ where: { id: userId } });
    if (!existing) {
      throw new NotFoundException({ code: 'PLATFORM_USER_NOT_FOUND', message: 'Platform operator not found' });
    }

    const updated = await this.prisma.client.platformUser.update({
      where: { id: userId },
      data: {
        ...(input.role ? { role: input.role } : {}),
        ...(input.status ? { status: input.status } : {}),
      },
      select: { id: true, email: true, fullName: true, role: true, status: true, mfaEnabled: true },
    });

    if (input.status === 'SUSPENDED') {
      const sessions = await this.prisma.client.platformSession.findMany({
        where: { userId, revokedAt: null },
        select: { id: true },
      });
      await this.prisma.client.platformSession.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      for (const s of sessions) {
        await this.redis.client.set(`revoked:platform:session:${s.id}`, '1', 'EX', 86400);
      }
    }

    await this.audit.record({
      actorDomain: 'PLATFORM',
      actorUserId,
      action: 'PLATFORM_USER_UPDATED',
      resourceType: 'platform_user',
      resourceId: userId,
      correlationId: meta.correlationId,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      metadata: { role: input.role, status: input.status },
    });

    return updated;
  }
}
