import { randomBytes } from 'node:crypto';
import type { PermissionKey, SystemRoleCode } from '@medrishi/types';

export interface PermissionDefinition {
  key: PermissionKey;
  module: string;
  description: string;
}

export const PERMISSION_CATALOG: readonly PermissionDefinition[] = [
  { key: 'medicine.view', module: 'Medicines', description: 'View pharmacy medicine master and catalog links' },
  { key: 'medicine.create', module: 'Medicines', description: 'Add new medicines to pharmacy catalog' },
  { key: 'medicine.update', module: 'Medicines', description: 'Edit medicine metadata and tax settings' },
  { key: 'inventory.view', module: 'Inventory', description: 'View stock levels, batches, and expiry reports' },
  { key: 'inventory.adjust', module: 'Inventory', description: 'Record stock adjustments, damage, or expiry write-offs' },
  { key: 'inventory.transfer', module: 'Inventory', description: 'Create and receive inter-branch stock transfers' },
  { key: 'sales.view', module: 'Sales & POS', description: 'View sales invoices and customer receipts' },
  { key: 'sales.create', module: 'Sales & POS', description: 'Create POS bills and collect payments' },
  { key: 'sales.cancel', module: 'Sales & POS', description: 'Cancel invoices, process returns and credit notes' },
  { key: 'purchase.view', module: 'Purchases', description: 'View purchase orders, supplier invoices, and GRNs' },
  { key: 'purchase.create', module: 'Purchases', description: 'Create purchase orders and draft GRNs' },
  { key: 'purchase.approve', module: 'Purchases', description: 'Approve and post GRNs into live inventory' },
  { key: 'reports.view', module: 'Reports', description: 'View financial, GST, and operational analytics reports' },
  { key: 'employees.manage', module: 'Administration', description: 'Create, update, and deactivate staff accounts' },
  { key: 'branches.manage', module: 'Administration', description: 'Create and manage branches and drug licences' },
  { key: 'roles.manage', module: 'Administration', description: 'Create custom roles and configure permissions' },
  { key: 'settings.manage', module: 'Administration', description: 'Modify organization settings and integrations' },
  { key: 'audit.view', module: 'Compliance', description: 'Inspect organization audit logs and statutory exports' },
] as const;

export const ALL_PERMISSION_KEYS: readonly PermissionKey[] = PERMISSION_CATALOG.map((p) => p.key);

export interface DefaultRoleDefinition {
  code: Exclude<SystemRoleCode, 'CUSTOM'>;
  name: string;
  description: string;
  permissions: readonly PermissionKey[];
}

export const DEFAULT_PHARMACY_ROLES: readonly DefaultRoleDefinition[] = [
  {
    code: 'OWNER',
    name: 'Owner',
    description: 'Full organization ownership and unrestricted administrative permissions',
    permissions: ALL_PERMISSION_KEYS,
  },
  {
    code: 'ORGANIZATION_ADMIN',
    name: 'Organization Admin',
    description: 'Full operational and administrative control across assigned branches',
    permissions: ALL_PERMISSION_KEYS,
  },
  {
    code: 'REGISTERED_PHARMACIST',
    name: 'Registered Pharmacist',
    description: 'Licensed pharmacist authorized for prescription verification, dispensing, and compliance',
    permissions: [
      'medicine.view',
      'medicine.create',
      'medicine.update',
      'inventory.view',
      'sales.view',
      'sales.create',
      'sales.cancel',
      'purchase.view',
      'reports.view',
      'audit.view',
    ],
  },
  {
    code: 'BRANCH_MANAGER',
    name: 'Branch Manager',
    description: 'Branch operations, inventory approvals, purchases, and staff coordination',
    permissions: [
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
      'audit.view',
    ],
  },
  {
    code: 'CASHIER',
    name: 'Cashier',
    description: 'POS billing and basic sales receipt viewing',
    permissions: ['medicine.view', 'inventory.view', 'sales.view', 'sales.create'],
  },
  {
    code: 'INVENTORY_MANAGER',
    name: 'Inventory Manager',
    description: 'Batch stock management, physical reconciliation, and branch transfers',
    permissions: [
      'medicine.view',
      'medicine.create',
      'medicine.update',
      'inventory.view',
      'inventory.adjust',
      'inventory.transfer',
      'purchase.view',
      'purchase.approve',
      'reports.view',
    ],
  },
  {
    code: 'PURCHASE_MANAGER',
    name: 'Purchase Manager',
    description: 'Supplier management, purchase orders, and GRN entry',
    permissions: ['medicine.view', 'inventory.view', 'purchase.view', 'purchase.create', 'purchase.approve', 'reports.view'],
  },
  {
    code: 'ACCOUNTANT',
    name: 'Accountant',
    description: 'Accounting ledgers, GST summaries, financial reports, and audit review',
    permissions: ['sales.view', 'purchase.view', 'reports.view', 'audit.view'],
  },
];

/**
 * Generates an RFC 9562 compliant UUIDv7 (48-bit Unix epoch ms + 12-bit rand_a + 62-bit rand_b).
 */
export function generateUuidV7(): string {
  const bytes = randomBytes(16);
  const nowMs = BigInt(Date.now());

  bytes[0] = Number((nowMs >> 40n) & 0xffn);
  bytes[1] = Number((nowMs >> 32n) & 0xffn);
  bytes[2] = Number((nowMs >> 24n) & 0xffn);
  bytes[3] = Number((nowMs >> 16n) & 0xffn);
  bytes[4] = Number((nowMs >> 8n) & 0xffn);
  bytes[5] = Number(nowMs & 0xffn);

  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x70; // version 7
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80; // variant 10xx

  const hex = bytes.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}
