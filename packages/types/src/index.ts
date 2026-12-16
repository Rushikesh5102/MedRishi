export type AuthDomain = 'platform' | 'tenant';

export type OrganizationStatus = 'TRIAL' | 'ACTIVE' | 'SUSPENDED';

export type GstAatoTier = 'BELOW_5CR' | 'FROM_5_TO_10CR' | 'ABOVE_10CR';

export type SubscriptionPlanCode = 'STARTER' | 'GROWTH' | 'CHAIN' | 'ENTERPRISE';

export type PlatformRoleCode = 'SUPER_ADMIN' | 'PLATFORM_ENGINEER' | 'CATALOG_CURATOR' | 'SUPPORT_AUDITED';

export type SystemRoleCode =
  | 'OWNER'
  | 'ORGANIZATION_ADMIN'
  | 'REGISTERED_PHARMACIST'
  | 'BRANCH_MANAGER'
  | 'CASHIER'
  | 'INVENTORY_MANAGER'
  | 'PURCHASE_MANAGER'
  | 'ACCOUNTANT'
  | 'CUSTOM';

export type PermissionKey =
  | 'medicine.view'
  | 'medicine.create'
  | 'medicine.update'
  | 'inventory.view'
  | 'inventory.adjust'
  | 'inventory.transfer'
  | 'sales.view'
  | 'sales.create'
  | 'sales.cancel'
  | 'purchase.view'
  | 'purchase.create'
  | 'purchase.approve'
  | 'reports.view'
  | 'employees.manage'
  | 'branches.manage'
  | 'roles.manage'
  | 'settings.manage'
  | 'audit.view';

export type BranchAccessScope = 'ALL_BRANCHES' | 'ASSIGNED_BRANCHES';

export interface ApiErrorDetail {
  field?: string;
  message: string;
}

export interface ApiErrorPayload {
  code: string;
  message: string;
  details?: ApiErrorDetail[];
}

export interface ApiMeta {
  requestId: string;
  timestamp: string;
  pagination?: {
    total: number;
    page: number;
    limit: number;
  };
}

export interface ApiEnvelope<T> {
  data: T | null;
  meta: ApiMeta;
  error: ApiErrorPayload | null;
}

export interface PlatformJwtPayload {
  sub: string;
  sid: string;
  email: string;
  role: PlatformRoleCode;
  aud: 'medrishi-platform';
  iss: 'medrishi-auth';
  mfaVerified: boolean;
}

export interface TenantJwtPayload {
  sub: string;
  sid: string;
  orgId: string;
  email: string;
  branchAccessScope: BranchAccessScope;
  aud: 'medrishi-app';
  iss: 'medrishi-auth';
  mfaVerified: boolean;
}

export interface AuthTokenResponse {
  accessToken: string;
  expiresInSeconds: number;
  mfaRequired?: boolean;
}

export interface EffectiveBranchRoleDto {
  branchId: string | null;
  branchCode: string | null;
  branchName: string | null;
  roleId: string;
  roleCode: SystemRoleCode;
  roleName: string;
}

export interface TenantSessionProfile {
  userId: string;
  organizationId: string;
  organizationName: string;
  organizationStatus: OrganizationStatus;
  email: string;
  fullName: string;
  branchAccessScope: BranchAccessScope;
  roles: EffectiveBranchRoleDto[];
  allowedBranchIds: string[];
  permissions: PermissionKey[];
  branches: BranchSummaryDto[];
}

export interface BranchSummaryDto {
  id: string;
  code: string;
  name: string;
  gstin: string | null;
  stateCode: string;
  city: string;
  isActive: boolean;
}

export interface OrganizationSummaryDto {
  id: string;
  name: string;
  legalEntityName: string;
  slug: string;
  status: OrganizationStatus;
  planCode: SubscriptionPlanCode;
  gstAatoTier: GstAatoTier;
  branchCount: number;
  employeeCount: number;
  createdAt: string;
}
