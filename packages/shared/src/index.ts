import type {
  CompositionIngredientInput,
  PermissionKey,
  ReleaseCharacteristic,
  SystemRoleCode,
} from '@medrishi/types';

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

export const DEFAULT_CHART_OF_ACCOUNTS = [
  { code: '1000', name: 'Cash in Hand', accountType: 'ASSET' },
  { code: '1010', name: 'Bank & UPI Settlement', accountType: 'ASSET' },
  { code: '1100', name: 'Customer Receivables', accountType: 'ASSET' },
  { code: '1200', name: 'Medicine Inventory Asset', accountType: 'ASSET' },
  { code: '1300', name: 'GST Input Tax Credit', accountType: 'ASSET' },
  { code: '2000', name: 'Supplier Accounts Payable', accountType: 'LIABILITY' },
  { code: '2100', name: 'GST Output CGST Payable', accountType: 'LIABILITY' },
  { code: '2110', name: 'GST Output SGST Payable', accountType: 'LIABILITY' },
  { code: '2120', name: 'GST Output IGST Payable', accountType: 'LIABILITY' },
  { code: '4000', name: 'Pharmacy Sales Revenue', accountType: 'INCOME' },
  { code: '4100', name: 'Sales Returns & Credit Notes', accountType: 'INCOME' },
  { code: '5000', name: 'Cost of Goods Sold', accountType: 'EXPENSE' },
  { code: '5100', name: 'Inventory Shrinkage & Expiry Write-off', accountType: 'EXPENSE' },
] as const;

export function generateUuidV7(): string {
  const bytes = new Uint8Array(16);
  globalThis.crypto.getRandomValues(bytes);
  const nowMs = BigInt(Date.now());

  bytes[0] = Number((nowMs >> 40n) & 0xffn);
  bytes[1] = Number((nowMs >> 32n) & 0xffn);
  bytes[2] = Number((nowMs >> 24n) & 0xffn);
  bytes[3] = Number((nowMs >> 16n) & 0xffn);
  bytes[4] = Number((nowMs >> 8n) & 0xffn);
  bytes[5] = Number(nowMs & 0xffn);

  bytes[6] = ((bytes[6] ?? 0) & 0x0f) | 0x70;
  bytes[8] = ((bytes[8] ?? 0) & 0x3f) | 0x80;

  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export interface GstLineInput {
  quantity: number;
  unitPriceInclusiveOfGst: number;
  discountPct: number;
  gstRate: number;
  isInterState: boolean;
}

export interface GstLineCalculation {
  grossAmount: number;
  discountAmount: number;
  netPayable: number;
  taxableValue: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  totalTaxAmount: number;
}

/**
 * Indian Retail Pharmacy MRP-inclusive GST back-calculation.
 * In Indian retail pharmacy POS, MRP/selling price is GST-inclusive.
 */
export function calculateGstInclusiveLine(input: GstLineInput): GstLineCalculation {
  const grossAmount = roundMoney(input.quantity * input.unitPriceInclusiveOfGst);
  const discountAmount = roundMoney((grossAmount * input.discountPct) / 100);
  const netPayable = roundMoney(grossAmount - discountAmount);
  const taxDivisor = 1 + input.gstRate / 100;
  const taxableValue = roundMoney(netPayable / taxDivisor);
  const totalTaxAmount = roundMoney(netPayable - taxableValue);

  if (input.isInterState) {
    return {
      grossAmount,
      discountAmount,
      netPayable,
      taxableValue,
      cgstAmount: 0,
      sgstAmount: 0,
      igstAmount: totalTaxAmount,
      totalTaxAmount,
    };
  }

  const cgstAmount = roundMoney(totalTaxAmount / 2);
  const sgstAmount = roundMoney(totalTaxAmount - cgstAmount);
  return {
    grossAmount,
    discountAmount,
    netPayable,
    taxableValue,
    cgstAmount,
    sgstAmount,
    igstAmount: 0,
    totalTaxAmount,
  };
}

/**
 * Calculates effective unit cost when Indian pharma distributors issue Free Quantity (e.g., 10 + 1 Free).
 */
export function calculateEffectivePurchaseUnitCost(params: {
  billedQtyUnits: number;
  freeQtyUnits: number;
  purchaseRatePerUnit: number;
  discountPct: number;
  gstRate: number;
}): { taxableAmount: number; gstAmount: number; netLineTotal: number; effectiveUnitCost: number } {
  const gross = roundMoney(params.billedQtyUnits * params.purchaseRatePerUnit);
  const discount = roundMoney((gross * params.discountPct) / 100);
  const taxableAmount = roundMoney(gross - discount);
  const gstAmount = roundMoney((taxableAmount * params.gstRate) / 100);
  const netLineTotal = roundMoney(taxableAmount + gstAmount);
  const totalUnits = params.billedQtyUnits + params.freeQtyUnits;
  const effectiveUnitCost = totalUnits > 0 ? roundMoney(taxableAmount / totalUnits) : 0;
  return { taxableAmount, gstAmount, netLineTotal, effectiveUnitCost };
}

export interface FefoBatchCandidate {
  id: string;
  batchNumber: string;
  expiryDate: Date | string;
  currentQtyUnits: number;
  isQuarantined: boolean;
}

export interface FefoAllocation {
  batchId: string;
  batchNumber: string;
  allocatedUnits: number;
}

/**
 * Allocates stock strictly by First Expiry, First Out (FEFO), excluding expired and quarantined batches.
 */
export function allocateFefoBatches(
  candidates: readonly FefoBatchCandidate[],
  requestedUnits: number,
  asOfDate: Date = new Date(),
): { allocations: FefoAllocation[]; remainingShortfall: number } {
  const cutoffMs = new Date(asOfDate.getFullYear(), asOfDate.getMonth(), asOfDate.getDate()).getTime();
  const eligible = candidates
    .filter((b) => {
      const expMs = new Date(b.expiryDate).getTime();
      return !b.isQuarantined && b.currentQtyUnits > 0 && expMs >= cutoffMs;
    })
    .sort((a, b) => new Date(a.expiryDate).getTime() - new Date(b.expiryDate).getTime());

  let needed = requestedUnits;
  const allocations: FefoAllocation[] = [];

  for (const batch of eligible) {
    if (needed <= 0) break;
    const take = Math.min(batch.currentQtyUnits, needed);
    if (take > 0) {
      allocations.push({ batchId: batch.id, batchNumber: batch.batchNumber, allocatedUnits: take });
      needed -= take;
    }
  }

  return { allocations, remainingShortfall: needed };
}

const INN_SYNONYMS: Record<string, string> = {
  acetaminophen: 'paracetamol',
  amoxycillin: 'amoxicillin',
  salbutamol: 'albuterol',
  frusemide: 'furosemide',
  lignocaine: 'lidocaine',
  adrenaline: 'epinephrine',
};

export function normalizeInnName(raw: string): string {
  const cleaned = raw.trim().toLowerCase().replace(/\s+/g, ' ');
  return INN_SYNONYMS[cleaned] ?? cleaned;
}

export function standardizeStrength(
  value: number,
  unit: string,
): { value: number; unit: string } {
  const u = unit.trim().toLowerCase();
  if (u === 'g' || u === 'gm' || u === 'gram') {
    return { value: roundMoney(value * 1000), unit: 'mg' };
  }
  if (u === 'mcg' || u === 'ug') {
    return { value: Math.round(value * 1000) / 1_000_000, unit: 'mg' };
  }
  if (u === 'l' || u === 'liter') {
    return { value: roundMoney(value * 1000), unit: 'ml' };
  }
  return { value: Math.round(value * 10000) / 10000, unit: u };
}

/**
 * Computes a deterministic canonical composition signature string & FNV/SHA-like fingerprint
 * for O(1) exact composition matching across active ingredients, salt forms, strengths,
 * dosage form, route, and release characteristic.
 */
export async function computeCompositionSignature(params: {
  ingredients: readonly CompositionIngredientInput[];
  dosageForm: string;
  route: string;
  releaseCharacteristic: ReleaseCharacteristic;
}): Promise<{ canonicalString: string; signatureHash: string }> {
  const normalizedIngredients = params.ingredients
    .map((ing) => {
      const inn = normalizeInnName(ing.innName);
      const salt = ing.saltName ? ing.saltName.trim().toLowerCase().replace(/\s+/g, ' ') : '';
      const std = standardizeStrength(ing.strengthValue, ing.strengthUnit);
      return `${inn}|${salt}|${std.value}${std.unit}`;
    })
    .sort();

  const canonicalString = [
    normalizedIngredients.join('+'),
    params.dosageForm.trim().toLowerCase(),
    params.route.trim().toLowerCase(),
    params.releaseCharacteristic.trim().toUpperCase(),
  ].join('::');

  const data = new TextEncoder().encode(canonicalString);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', data);
  const signatureHash = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');

  return { canonicalString, signatureHash };
}
