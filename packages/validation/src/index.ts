import { z } from 'zod';

export const permissionKeySchema = z.enum([
  'medicine.view',
  'medicine.create',
  'medicine.update',
  'inventory.view',
  'inventory.adjust',
  'inventory.transfer',
  'sales.view',
  'sales.create',
  'sales.cancel',
  'purchase.view',
  'purchase.create',
  'purchase.approve',
  'reports.view',
  'employees.manage',
  'branches.manage',
  'roles.manage',
  'settings.manage',
  'audit.view',
]);

export const loginSchema = z.object({
  email: z.string().trim().email().max(255).toLowerCase(),
  password: z.string().min(8).max(128),
  totpCode: z.string().regex(/^\d{6}$/).optional(),
});

export const createOrganizationSchema = z.object({
  name: z.string().trim().min(2).max(160),
  legalEntityName: z.string().trim().min(2).max(200),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(64)
    .regex(/^[a-z0-9-]+$/, 'Slug must contain lowercase letters, numbers, and hyphens only'),
  pan: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{5}[0-9]{4}[A-Z]$/, 'Invalid Indian PAN format')
    .optional(),
  planCode: z.enum(['STARTER', 'GROWTH', 'CHAIN', 'ENTERPRISE']).default('STARTER'),
  gstAatoTier: z.enum(['BELOW_5CR', 'FROM_5_TO_10CR', 'ABOVE_10CR']).default('BELOW_5CR'),
  initialBranch: z.object({
    code: z.string().trim().min(2).max(16).toUpperCase(),
    name: z.string().trim().min(2).max(120),
    gstin: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/, 'Invalid Indian GSTIN')
      .optional(),
    stateCode: z.string().trim().regex(/^[0-9]{2}$/, '2-digit GST state code required'),
    city: z.string().trim().min(2).max(80),
    addressLine1: z.string().trim().min(3).max(200),
    pincode: z.string().trim().regex(/^[1-9][0-9]{5}$/, 'Invalid 6-digit Indian pincode'),
  }),
  ownerUser: z.object({
    fullName: z.string().trim().min(2).max(120),
    email: z.string().trim().email().max(255).toLowerCase(),
    password: z
      .string()
      .min(10)
      .max(128)
      .regex(/[A-Z]/, 'Password requires an uppercase letter')
      .regex(/[a-z]/, 'Password requires a lowercase letter')
      .regex(/[0-9]/, 'Password requires a number'),
  }),
});

export const updateOrganizationStatusSchema = z.object({
  status: z.enum(['TRIAL', 'ACTIVE', 'SUSPENDED']),
  reason: z.string().trim().min(3).max(500),
});

export const createPlatformUserSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(255).toLowerCase(),
  password: z.string().min(12).max(128),
  role: z.enum(['SUPER_ADMIN', 'PLATFORM_ENGINEER', 'CATALOG_CURATOR', 'SUPPORT_AUDITED']),
});

export const createBranchSchema = z.object({
  code: z.string().trim().min(2).max(16).toUpperCase(),
  name: z.string().trim().min(2).max(120),
  gstin: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/)
    .optional(),
  stateCode: z.string().trim().regex(/^[0-9]{2}$/),
  city: z.string().trim().min(2).max(80),
  addressLine1: z.string().trim().min(3).max(200),
  pincode: z.string().trim().regex(/^[1-9][0-9]{5}$/),
});

export const createEmployeeSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(255).toLowerCase(),
  password: z.string().min(10).max(128),
  phone: z.string().trim().regex(/^[6-9][0-9]{9}$/, 'Invalid 10-digit Indian mobile').optional(),
  branchAccessScope: z.enum(['ALL_BRANCHES', 'ASSIGNED_BRANCHES']).default('ASSIGNED_BRANCHES'),
  roleId: z.string().uuid(),
  branchIds: z.array(z.string().uuid()).default([]),
  pharmacistRegNo: z.string().trim().min(3).max(60).optional(),
  statePharmacyCouncil: z.string().trim().min(2).max(120).optional(),
});

export const createRoleSchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(300).optional(),
  permissions: z.array(permissionKeySchema).min(1),
});

export const updateRolePermissionsSchema = z.object({
  permissions: z.array(permissionKeySchema),
});

export const auditQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  action: z.string().trim().max(100).optional(),
  resourceType: z.string().trim().max(80).optional(),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type CreateOrganizationInput = z.infer<typeof createOrganizationSchema>;
export type UpdateOrganizationStatusInput = z.infer<typeof updateOrganizationStatusSchema>;
export type CreatePlatformUserInput = z.infer<typeof createPlatformUserSchema>;
export type CreateBranchInput = z.infer<typeof createBranchSchema>;
export type CreateEmployeeInput = z.infer<typeof createEmployeeSchema>;
export type CreateRoleInput = z.infer<typeof createRoleSchema>;
export type UpdateRolePermissionsInput = z.infer<typeof updateRolePermissionsSchema>;
export type AuditQueryInput = z.infer<typeof auditQuerySchema>;
