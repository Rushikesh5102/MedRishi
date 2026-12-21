import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ALL_PERMISSION_KEYS, PERMISSION_CATALOG, generateUuidV7 } from '@medrishi/shared';
import type { PermissionKey, TenantSessionProfile } from '@medrishi/types';
import type {
  CreateBranchInput,
  CreateEmployeeInput,
  CreateRoleInput,
  UpdateRolePermissionsInput,
} from '@medrishi/validation';
import { PrismaService } from '../prisma/prisma.module.js';
import { CryptoService } from '../crypto/crypto.module.js';
import { AuditService } from '../audit/audit.module.js';
import type { RequestMeta } from '../platform/platform-auth.service.js';

@Injectable()
export class TenantAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly crypto: CryptoService,
    private readonly audit: AuditService,
  ) {}

  async getDashboard(profile: TenantSessionProfile, activeBranchId: string | null) {
    return this.prisma.withTenant(profile.organizationId, async (tx) => {
      const now = new Date();
      const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
      const sixtyDaysLater = new Date(now.getTime() + 60 * 86_400_000);
      const branchScope = activeBranchId ? { branchId: activeBranchId } : {};

      const [
        org,
        branches,
        employeesCount,
        rolesCount,
        todaySalesRows,
        monthSalesRows,
        batches,
        medicines,
        suppliers,
        customers,
        recentInvoices,
        orgMonthSalesRows,
        monthGrns,
        pendingDocsCount,
        pendingRxCount,
        reconcileInvoicesCount,
        topSoldItems,
      ] = await Promise.all([
        tx.organization.findUniqueOrThrow({ where: { id: profile.organizationId } }),
        tx.branch.findMany({ where: { organizationId: profile.organizationId } }),
        tx.tenantUser.count({ where: { organizationId: profile.organizationId } }),
        tx.role.count({ where: { organizationId: profile.organizationId } }),
        tx.salesInvoice.findMany({
          where: { organizationId: profile.organizationId, ...branchScope, billedAt: { gte: todayStart } },
          select: { grandTotal: true, cogsTotal: true },
        }),
        tx.salesInvoice.findMany({
          where: { organizationId: profile.organizationId, ...branchScope, billedAt: { gte: monthStart } },
          select: { branchId: true, grandTotal: true, cogsTotal: true },
        }),
        tx.inventoryBatch.findMany({
          where: { organizationId: profile.organizationId, ...branchScope },
          select: { tenantMedicineId: true, currentQtyUnits: true, purchaseRate: true, mrp: true, expiryDate: true },
        }),
        tx.tenantMedicine.findMany({
          where: { organizationId: profile.organizationId, isActive: true },
          select: { id: true, minStockLevel: true, brandName: true },
        }),
        tx.supplier.findMany({
          where: { organizationId: profile.organizationId },
          select: { outstandingBalance: true },
        }),
        tx.customer.findMany({
          where: { organizationId: profile.organizationId },
          select: { outstandingBalance: true },
        }),
        tx.salesInvoice.findMany({
          where: { organizationId: profile.organizationId, ...branchScope },
          orderBy: { billedAt: 'desc' },
          take: 8,
          select: { id: true, invoiceNumber: true, grandTotal: true, syncStatus: true, billedAt: true },
        }),
        tx.salesInvoice.findMany({
          where: { organizationId: profile.organizationId, billedAt: { gte: monthStart } },
          select: { branchId: true, grandTotal: true },
        }),
        tx.goodsReceiptNote.findMany({
          where: { organizationId: profile.organizationId, ...branchScope, receivedAt: { gte: monthStart } },
          select: { netTotal: true },
        }),
        tx.documentIngestionJob.count({
          where: { organizationId: profile.organizationId, ...branchScope, status: 'NEEDS_REVIEW' },
        }),
        tx.prescription.count({
          where: { organizationId: profile.organizationId, ...branchScope, verificationStatus: 'PENDING' },
        }),
        tx.salesInvoice.count({
          where: { organizationId: profile.organizationId, ...branchScope, syncStatus: 'RECONCILE_REQUIRED' },
        }),
        tx.salesInvoiceItem.groupBy({
          by: ['tenantMedicineId'],
          where: {
            organizationId: profile.organizationId,
            invoice: { ...branchScope, billedAt: { gte: monthStart } },
          },
          _sum: { quantityUnits: true, lineTotal: true },
          orderBy: { _sum: { quantityUnits: 'desc' } },
          take: 5,
        }),
      ]);

      const todaySales = todaySalesRows.reduce((s, r) => s + Number(r.grandTotal), 0);
      const todayCogs = todaySalesRows.reduce((s, r) => s + Number(r.cogsTotal), 0);
      const monthlySales = monthSalesRows.reduce((s, r) => s + Number(r.grandTotal), 0);
      const monthlyCogs = monthSalesRows.reduce((s, r) => s + Number(r.cogsTotal), 0);

      let inventoryCostValuation = 0;
      let inventoryMrpValuation = 0;
      let expiringSoonCount = 0;
      let expiredStockCount = 0;
      const qtyByMed = new Map<string, number>();

      for (const b of batches) {
        if (b.currentQtyUnits > 0) {
          inventoryCostValuation += b.currentQtyUnits * Number(b.purchaseRate);
          inventoryMrpValuation += b.currentQtyUnits * Number(b.mrp);
          if (b.expiryDate < todayStart) expiredStockCount++;
          else if (b.expiryDate <= sixtyDaysLater) expiringSoonCount++;
        }
        qtyByMed.set(b.tenantMedicineId, (qtyByMed.get(b.tenantMedicineId) ?? 0) + b.currentQtyUnits);
      }

      let lowStockCount = 0;
      let outOfStockCount = 0;
      for (const m of medicines) {
        const q = qtyByMed.get(m.id) ?? 0;
        if (q <= 0) outOfStockCount++;
        else if (q <= m.minStockLevel) lowStockCount++;
      }

      const supplierPayables = suppliers.reduce((s, x) => s + Number(x.outstandingBalance), 0);
      const customerReceivables = customers.reduce((s, x) => s + Number(x.outstandingBalance), 0);

      const branchTotals = new Map<string, number>();
      for (const row of orgMonthSalesRows) {
        branchTotals.set(row.branchId, (branchTotals.get(row.branchId) ?? 0) + Number(row.grandTotal));
      }

      const monthlyPurchasesTotal = monthGrns.reduce((s, r) => s + Number(r.netTotal), 0);
      const medNameById = new Map(medicines.map((m) => [m.id, m.brandName]));

      return {
        organization: {
          id: org.id,
          name: org.name,
          legalEntityName: org.legalEntityName,
          slug: org.slug,
          status: org.status,
          planCode: org.planCode,
          gstAatoTier: org.gstAatoTier,
        },
        activeBranchId,
        counts: {
          branches: branches.length,
          employees: employeesCount,
          roles: rolesCount,
          medicines: medicines.length,
        },
        kpis: {
          todaySales: Math.round(todaySales * 100) / 100,
          todayTransactionCount: todaySalesRows.length,
          todayEstimatedGrossProfit: Math.round((todaySales - todayCogs) * 100) / 100,
          monthlySales: Math.round(monthlySales * 100) / 100,
          monthlyTransactionCount: monthSalesRows.length,
          monthlyEstimatedGrossProfit: Math.round((monthlySales - monthlyCogs) * 100) / 100,
          monthlyPurchasesTotal: Math.round(monthlyPurchasesTotal * 100) / 100,
          inventoryCostValuation: Math.round(inventoryCostValuation * 100) / 100,
          inventoryMrpValuation: Math.round(inventoryMrpValuation * 100) / 100,
          lowStockCount,
          outOfStockCount,
          expiringSoonCount,
          expiredStockCount,
          supplierPayables: Math.round(supplierPayables * 100) / 100,
          customerReceivables: Math.round(customerReceivables * 100) / 100,
        },
        pendingApprovals: {
          pendingDocumentJobs: pendingDocsCount,
          pendingPrescriptions: pendingRxCount,
          reconcileRequiredInvoices: reconcileInvoicesCount,
        },
        fastMovingMedicines: topSoldItems.map((item) => ({
          tenantMedicineId: item.tenantMedicineId,
          brandName: medNameById.get(item.tenantMedicineId) ?? 'Unknown Medicine',
          unitsSold: item._sum.quantityUnits ?? 0,
          revenue: Math.round(Number(item._sum.lineTotal ?? 0) * 100) / 100,
        })),
        recentTransactions: recentInvoices.map((inv) => ({
          id: inv.id,
          invoiceNumber: inv.invoiceNumber,
          grandTotal: Number(inv.grandTotal),
          syncStatus: inv.syncStatus,
          billedAt: inv.billedAt.toISOString(),
        })),
        branchComparison: branches.map((b) => ({
          branchId: b.id,
          code: b.code,
          name: b.name,
          monthlySales: Math.round((branchTotals.get(b.id) ?? 0) * 100) / 100,
        })),
        implementedPhase: 'PHASE_10_PRODUCT_EXPANSION',
        upcomingModules: [],
      };
    });
  }

  async listBranches(profile: TenantSessionProfile) {
    return this.prisma.withTenant(profile.organizationId, async (tx) => {
      const branches = await tx.branch.findMany({
        where: { organizationId: profile.organizationId },
        include: { licenses: true },
        orderBy: { createdAt: 'asc' },
      });
      if (profile.branchAccessScope === 'ALL_BRANCHES') {
        return branches;
      }
      return branches.filter((b) => profile.allowedBranchIds.includes(b.id));
    });
  }

  async getBranch(profile: TenantSessionProfile, branchId: string) {
    return this.prisma.withTenant(profile.organizationId, async (tx) => {
      const branch = await tx.branch.findFirst({
        where: { id: branchId, organizationId: profile.organizationId },
        include: { licenses: true, terminals: true },
      });
      if (!branch) {
        throw new NotFoundException({ code: 'BRANCH_NOT_FOUND', message: 'Branch not found' });
      }
      return branch;
    });
  }

  async createBranch(
    profile: TenantSessionProfile,
    input: CreateBranchInput,
    meta: RequestMeta,
  ) {
    const branchId = generateUuidV7();
    try {
      const created = await this.prisma.withTenant(profile.organizationId, async (tx) => {
        const branch = await tx.branch.create({
          data: {
            id: branchId,
            organizationId: profile.organizationId,
            code: input.code,
            name: input.name,
            gstin: input.gstin ?? null,
            stateCode: input.stateCode,
            city: input.city,
            addressLine1: input.addressLine1,
            pincode: input.pincode,
            isActive: true,
          },
        });
        await this.audit.record(
          {
            actorDomain: 'TENANT',
            actorUserId: profile.userId,
            organizationId: profile.organizationId,
            branchId: branch.id,
            action: 'TENANT_BRANCH_CREATED',
            resourceType: 'branch',
            resourceId: branch.id,
            correlationId: meta.correlationId,
            ipAddress: meta.ipAddress,
            userAgent: meta.userAgent,
            metadata: { code: branch.code, city: branch.city },
          },
          tx,
        );
        return branch;
      });
      return created;
    } catch (err: unknown) {
      if (err && typeof err === 'object' && 'code' in err && (err as { code: string }).code === 'P2002') {
        throw new ConflictException({ code: 'BRANCH_CODE_EXISTS', message: 'Branch code already exists in organization' });
      }
      throw err;
    }
  }

  async listRolesAndPermissions(organizationId: string) {
    return this.prisma.withTenant(organizationId, async (tx) => {
      const roles = await tx.role.findMany({
        where: { organizationId },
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
          permissions: r.rolePermissions.map((rp) => rp.permissionKey),
        })),
      };
    });
  }

  async createCustomRole(
    profile: TenantSessionProfile,
    input: CreateRoleInput,
    meta: RequestMeta,
  ) {
    const roleId = generateUuidV7();
    try {
      return await this.prisma.withTenant(profile.organizationId, async (tx) => {
        const role = await tx.role.create({
          data: {
            id: roleId,
            organizationId: profile.organizationId,
            code: 'CUSTOM',
            name: input.name,
            description: input.description ?? null,
            isSystem: false,
          },
        });
        await tx.rolePermission.createMany({
          data: input.permissions.map((permissionKey) => ({
            id: generateUuidV7(),
            organizationId: profile.organizationId,
            roleId,
            permissionKey,
          })),
        });
        await this.audit.record(
          {
            actorDomain: 'TENANT',
            actorUserId: profile.userId,
            organizationId: profile.organizationId,
            action: 'TENANT_ROLE_CREATED',
            resourceType: 'role',
            resourceId: role.id,
            correlationId: meta.correlationId,
            ipAddress: meta.ipAddress,
            userAgent: meta.userAgent,
            metadata: { name: role.name, permissions: input.permissions },
          },
          tx,
        );
        return { ...role, permissions: input.permissions };
      });
    } catch (err: unknown) {
      if (err && typeof err === 'object' && 'code' in err && (err as { code: string }).code === 'P2002') {
        throw new ConflictException({ code: 'ROLE_NAME_EXISTS', message: 'Role name already exists' });
      }
      throw err;
    }
  }

  async updateRolePermissions(
    profile: TenantSessionProfile,
    roleId: string,
    input: UpdateRolePermissionsInput,
    meta: RequestMeta,
  ) {
    const invalid = input.permissions.filter((p) => !ALL_PERMISSION_KEYS.includes(p as PermissionKey));
    if (invalid.length > 0) {
      throw new BadRequestException({ code: 'INVALID_PERMISSIONS', message: `Unknown permissions: ${invalid.join(', ')}` });
    }

    return this.prisma.withTenant(profile.organizationId, async (tx) => {
      const role = await tx.role.findFirst({
        where: { id: roleId, organizationId: profile.organizationId },
      });
      if (!role) {
        throw new NotFoundException({ code: 'ROLE_NOT_FOUND', message: 'Role not found' });
      }
      if (role.code === 'OWNER') {
        throw new ForbiddenException({
          code: 'OWNER_ROLE_LOCKED',
          message: 'System OWNER role permissions cannot be stripped',
        });
      }

      await tx.rolePermission.deleteMany({
        where: { roleId, organizationId: profile.organizationId },
      });
      if (input.permissions.length > 0) {
        await tx.rolePermission.createMany({
          data: input.permissions.map((permissionKey) => ({
            id: generateUuidV7(),
            organizationId: profile.organizationId,
            roleId,
            permissionKey,
          })),
        });
      }

      await this.audit.record(
        {
          actorDomain: 'TENANT',
          actorUserId: profile.userId,
          organizationId: profile.organizationId,
          action: 'TENANT_ROLE_PERMISSIONS_UPDATED',
          resourceType: 'role',
          resourceId: role.id,
          correlationId: meta.correlationId,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: { roleName: role.name, permissions: input.permissions },
        },
        tx,
      );

      return { id: role.id, name: role.name, code: role.code, permissions: input.permissions };
    });
  }

  async listEmployees(profile: TenantSessionProfile) {
    return this.prisma.withTenant(profile.organizationId, async (tx) => {
      const users = await tx.tenantUser.findMany({
        where: { organizationId: profile.organizationId },
        include: {
          branchRoles: {
            include: {
              role: { select: { id: true, code: true, name: true } },
              branch: { select: { id: true, code: true, name: true } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      });

      return users.map((u) => ({
        id: u.id,
        email: u.email,
        fullName: u.fullName,
        status: u.status,
        branchAccessScope: u.branchAccessScope,
        pharmacistRegNo: u.pharmacistRegNo,
        statePharmacyCouncil: u.statePharmacyCouncil,
        mfaEnabled: u.mfaEnabled,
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
      }));
    });
  }

  async createEmployee(
    profile: TenantSessionProfile,
    input: CreateEmployeeInput,
    meta: RequestMeta,
  ) {
    const existing = await this.prisma.client.$queryRaw<Array<{ id: string }>>`
      SELECT id FROM tenant.auth_lookup_user_by_email(${input.email})
    `;
    if (existing.length > 0) {
      throw new ConflictException({ code: 'EMAIL_EXISTS', message: 'Email is already registered' });
    }

    if (input.branchAccessScope === 'ASSIGNED_BRANCHES' && input.branchIds.length === 0) {
      throw new BadRequestException({
        code: 'BRANCH_ASSIGNMENT_REQUIRED',
        message: 'At least one branch must be assigned when branchAccessScope is ASSIGNED_BRANCHES',
      });
    }

    const userId = generateUuidV7();
    const passwordHash = await this.crypto.hashPassword(input.password);
    const phoneEncrypted = input.phone ? this.crypto.encryptField(input.phone) : null;

    return this.prisma.withTenant(profile.organizationId, async (tx) => {
      const role = await tx.role.findFirst({
        where: { id: input.roleId, organizationId: profile.organizationId },
      });
      if (!role) {
        throw new NotFoundException({ code: 'ROLE_NOT_FOUND', message: 'Selected role not found in organization' });
      }

      if (input.branchAccessScope === 'ASSIGNED_BRANCHES') {
        const validBranches = await tx.branch.findMany({
          where: { organizationId: profile.organizationId, id: { in: input.branchIds } },
          select: { id: true },
        });
        if (validBranches.length !== input.branchIds.length) {
          throw new BadRequestException({
            code: 'INVALID_BRANCH_IDS',
            message: 'One or more branchIds do not belong to this organization',
          });
        }
      }

      const created = await tx.tenantUser.create({
        data: {
          id: userId,
          organizationId: profile.organizationId,
          email: input.email,
          fullName: input.fullName,
          phoneEncrypted,
          passwordHash,
          status: 'ACTIVE',
          branchAccessScope: input.branchAccessScope,
          pharmacistRegNo: input.pharmacistRegNo ?? null,
          statePharmacyCouncil: input.statePharmacyCouncil ?? null,
        },
      });

      if (input.branchAccessScope === 'ALL_BRANCHES') {
        await tx.userBranchRole.create({
          data: {
            id: generateUuidV7(),
            organizationId: profile.organizationId,
            userId,
            roleId: role.id,
            branchId: null,
          },
        });
      } else {
        await tx.userBranchRole.createMany({
          data: input.branchIds.map((branchId) => ({
            id: generateUuidV7(),
            organizationId: profile.organizationId,
            userId,
            roleId: role.id,
            branchId,
          })),
        });
      }

      await this.audit.record(
        {
          actorDomain: 'TENANT',
          actorUserId: profile.userId,
          organizationId: profile.organizationId,
          action: 'TENANT_EMPLOYEE_CREATED',
          resourceType: 'tenant_user',
          resourceId: userId,
          correlationId: meta.correlationId,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: {
            roleCode: role.code,
            branchAccessScope: input.branchAccessScope,
            branchCount: input.branchIds.length,
          },
        },
        tx,
      );

      return {
        id: created.id,
        email: created.email,
        fullName: created.fullName,
        status: created.status,
        branchAccessScope: created.branchAccessScope,
      };
    });
  }

  async updateEmployeeStatus(
    profile: TenantSessionProfile,
    targetUserId: string,
    status: 'ACTIVE' | 'INACTIVE',
    meta: RequestMeta,
  ) {
    if (targetUserId === profile.userId && status !== 'ACTIVE') {
      throw new BadRequestException({ code: 'SELF_DEACTIVATION_BLOCKED', message: 'Cannot deactivate your own account' });
    }
    return this.prisma.withTenant(profile.organizationId, async (tx) => {
      const target = await tx.tenantUser.findFirst({
        where: { id: targetUserId, organizationId: profile.organizationId },
      });
      if (!target) {
        throw new NotFoundException({ code: 'EMPLOYEE_NOT_FOUND', message: 'Employee not found' });
      }
      const updated = await tx.tenantUser.update({
        where: { id: targetUserId },
        data: { status },
      });
      if (status !== 'ACTIVE') {
        await tx.tenantSession.updateMany({
          where: { userId: targetUserId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
      await this.audit.record(
        {
          actorDomain: 'TENANT',
          actorUserId: profile.userId,
          organizationId: profile.organizationId,
          action: 'TENANT_EMPLOYEE_STATUS_UPDATED',
          resourceType: 'tenant_user',
          resourceId: targetUserId,
          correlationId: meta.correlationId,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: { newStatus: status },
        },
        tx,
      );
      return { id: updated.id, status: updated.status };
    });
  }

  async listAuditLogs(
    organizationId: string,
    params: { page: number; limit: number; action?: string; resourceType?: string },
  ) {
    const skip = (params.page - 1) * params.limit;
    const where = {
      organizationId,
      ...(params.action ? { action: params.action } : {}),
      ...(params.resourceType ? { resourceType: params.resourceType } : {}),
    };

    const [items, total] = await this.prisma.withTenant(organizationId, async (tx) =>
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
