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

export const createBranchLicenseSchema = z.object({
  formType: z.enum(['FORM_20', 'FORM_21', 'FORM_20F', 'FORM_20B', 'FORM_21B', 'NDPS']),
  licenseNumber: z.string().trim().min(3).max(80),
  validFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  validUntil: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export const createPosTerminalSchema = z.object({
  terminalCode: z.string().trim().min(2).max(16).toUpperCase(),
  name: z.string().trim().min(2).max(80),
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

// ============================================================================
// PHASE 3: MEDICINE MASTER, INVENTORY, PURCHASES, CUSTOMERS, POS, COMPLIANCE
// ============================================================================

export const createTenantMedicineSchema = z.object({
  localSku: z.string().trim().min(2).max(40).toUpperCase(),
  barcode: z.string().trim().min(4).max(64).optional(),
  brandName: z.string().trim().min(2).max(160),
  genericComposition: z.string().trim().min(2).max(300),
  manufacturerName: z.string().trim().max(160).optional(),
  dosageForm: z.string().trim().min(2).max(60).default('Tablet'),
  packLabel: z.string().trim().min(2).max(80).default('Strip of 10'),
  unitsPerPack: z.coerce.number().int().min(1).max(1000).default(10),
  hsnCode: z.string().trim().regex(/^[0-9]{4,8}$/, 'HSN code must be 4-8 digits').default('3004'),
  gstRate: z.coerce.number().refine((v) => [0, 5, 12, 18, 28].includes(v), 'Supported GST slabs: 0, 5, 12, 18, 28').default(12),
  scheduleClass: z.enum(['OTC', 'H', 'H1', 'X', 'G', 'NDPS', 'C_C1']).default('OTC'),
  minStockLevel: z.coerce.number().int().min(0).max(100000).default(10),
  reorderQty: z.coerce.number().int().min(0).max(100000).default(50),
  rackLocation: z.string().trim().max(60).optional(),
});

export const createSupplierSchema = z.object({
  name: z.string().trim().min(2).max(160),
  gstin: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/, 'Invalid GSTIN')
    .optional(),
  drugLicenseNo: z.string().trim().max(80).optional(),
  phone: z.string().trim().min(8).max(20).optional(),
  email: z.string().trim().email().max(255).optional(),
  address: z.string().trim().max(300).optional(),
  stateCode: z.string().trim().regex(/^[0-9]{2}$/).default('27'),
  paymentTermsDays: z.coerce.number().int().min(0).max(365).default(30),
});

export const supplierPaymentSchema = z.object({
  amount: z.coerce.number().positive().max(100000000),
  paymentMode: z.enum(['CASH', 'UPI', 'CARD', 'NEFT_RTGS', 'CHEQUE']),
  referenceNo: z.string().trim().max(80).optional(),
  notes: z.string().trim().max(300).optional(),
});

export const createPurchaseOrderSchema = z.object({
  supplierId: z.string().uuid(),
  expectedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  notes: z.string().trim().max(400).optional(),
  items: z
    .array(
      z.object({
        tenantMedicineId: z.string().uuid(),
        orderedQtyUnits: z.coerce.number().int().min(1).max(1000000),
        expectedUnitRate: z.coerce.number().nonnegative().max(1000000),
      }),
    )
    .min(1)
    .max(200),
});

export const createGrnSchema = z.object({
  supplierId: z.string().uuid(),
  purchaseOrderId: z.string().uuid().optional(),
  supplierInvoiceNo: z.string().trim().min(1).max(60),
  supplierInvoiceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  items: z
    .array(
      z.object({
        tenantMedicineId: z.string().uuid(),
        batchNumber: z.string().trim().min(1).max(60).toUpperCase(),
        mfgDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        expiryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        billedQtyUnits: z.coerce.number().int().min(1).max(1000000),
        freeQtyUnits: z.coerce.number().int().min(0).max(1000000).default(0),
        purchaseRatePerUnit: z.coerce.number().nonnegative().max(1000000),
        mrpPerUnit: z.coerce.number().positive().max(1000000),
        ptrPerUnit: z.coerce.number().nonnegative().max(1000000).optional(),
        discountPct: z.coerce.number().min(0).max(100).default(0),
        gstRate: z.coerce.number().min(0).max(28),
      }),
    )
    .min(1)
    .max(250),
});

export const createCustomerSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  phone: z.string().trim().regex(/^[6-9][0-9]{9}$/, 'Invalid 10-digit Indian mobile number'),
  address: z.string().trim().max(300).optional(),
  allergies: z.array(z.string().trim().min(1).max(80)).max(30).default([]),
  dpdpTransactionalConsent: z.boolean().default(true),
  dpdpMarketingConsent: z.boolean().default(false),
  consentNoticeVersion: z.string().trim().max(32).default('v1.0-IN'),
});

export const updateCustomerConsentSchema = z.object({
  dpdpTransactionalConsent: z.boolean(),
  dpdpMarketingConsent: z.boolean(),
  consentNoticeVersion: z.string().trim().max(32).default('v1.0-IN'),
});

export const stockAdjustmentSchema = z.object({
  batchId: z.string().uuid(),
  adjustmentType: z.enum(['ADJUSTMENT_DAMAGE', 'ADJUSTMENT_EXPIRED', 'ADJUSTMENT_AUDIT']),
  qtyDeltaUnits: z.coerce.number().int().refine((n) => n !== 0, 'Quantity delta cannot be zero'),
  reasonCode: z.string().trim().min(3).max(200),
});

export const createStockTransferSchema = z.object({
  toBranchId: z.string().uuid(),
  notes: z.string().trim().max(300).optional(),
  items: z
    .array(
      z.object({
        batchId: z.string().uuid(),
        qtyUnits: z.coerce.number().int().min(1).max(1000000),
      }),
    )
    .min(1)
    .max(100),
});

export const posSaleItemSchema = z.object({
  tenantMedicineId: z.string().uuid(),
  batchId: z.string().uuid().optional(),
  quantityUnits: z.coerce.number().int().min(1).max(100000),
  unitSellingPrice: z.coerce.number().positive().max(1000000).optional(),
  discountPct: z.coerce.number().min(0).max(100).default(0),
});

export const posPaymentInputSchema = z.object({
  method: z.enum(['CASH', 'UPI', 'CARD', 'CREDIT_ACCOUNT', 'CREDIT_NOTE']),
  amount: z.coerce.number().positive().max(100000000),
  referenceNo: z.string().trim().max(80).optional(),
});

export const createPosInvoiceSchema = z.object({
  clientTxnUuid: z.string().uuid(),
  invoiceNumber: z.string().trim().min(3).max(32).optional(),
  terminalCode: z.string().trim().min(2).max(16).optional(),
  customerId: z.string().uuid().optional(),
  buyerGstin: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/)
    .optional(),
  placeOfSupplyStateCode: z.string().trim().regex(/^[0-9]{2}$/).optional(),
  patientName: z.string().trim().max(120).optional(),
  patientAddress: z.string().trim().max(240).optional(),
  prescriberName: z.string().trim().max(120).optional(),
  prescriberAddress: z.string().trim().max(240).optional(),
  prescriptionRefNo: z.string().trim().max(80).optional(),
  billedAt: z.string().datetime().optional(),
  items: z.array(posSaleItemSchema).min(1).max(100),
  payments: z.array(posPaymentInputSchema).min(1).max(10),
});

export const posSyncBatchSchema = z.object({
  terminalCode: z.string().trim().min(2).max(16),
  transactions: z.array(createPosInvoiceSchema).min(1).max(100),
});

export const returnDispositionSchema = z.enum([
  'RESTOCKABLE',
  'QUARANTINED',
  'DAMAGED',
  'EXPIRED',
  'NON_RESTOCKABLE',
]);

export const createSalesReturnSchema = z.object({
  salesInvoiceId: z.string().uuid(),
  reason: z.string().trim().min(3).max(300),
  items: z
    .array(
      z.object({
        salesInvoiceItemId: z.string().uuid(),
        returnQtyUnits: z.coerce.number().int().min(1).max(100000),
        disposition: returnDispositionSchema.default('RESTOCKABLE'),
      }),
    )
    .min(1)
    .max(100),
});

export const createPurchaseReturnSchema = z.object({
  supplierId: z.string().uuid(),
  grnId: z.string().uuid(),
  reason: z.string().trim().min(3).max(300),
  items: z
    .array(
      z.object({
        batchNumber: z.string().trim().min(1).max(64),
        tenantMedicineId: z.string().uuid(),
        returnQtyUnits: z.coerce.number().int().min(1).max(100000),
        reasonCode: z.enum(['DAMAGED', 'EXPIRED', 'DEFECTIVE', 'EXCESS_STOCK', 'NEAR_EXPIRY']).default('EXCESS_STOCK'),
      }),
    )
    .min(1)
    .max(100),
});
export type CreatePurchaseReturnInput = z.infer<typeof createPurchaseReturnSchema>;

export type LoginInput = z.infer<typeof loginSchema>;
export type CreateOrganizationInput = z.infer<typeof createOrganizationSchema>;
export type UpdateOrganizationStatusInput = z.infer<typeof updateOrganizationStatusSchema>;
export type CreatePlatformUserInput = z.infer<typeof createPlatformUserSchema>;
export type CreateBranchInput = z.infer<typeof createBranchSchema>;
export type CreateBranchLicenseInput = z.infer<typeof createBranchLicenseSchema>;
export type CreatePosTerminalInput = z.infer<typeof createPosTerminalSchema>;
export type CreateEmployeeInput = z.infer<typeof createEmployeeSchema>;
export type CreateRoleInput = z.infer<typeof createRoleSchema>;
export type UpdateRolePermissionsInput = z.infer<typeof updateRolePermissionsSchema>;
export type AuditQueryInput = z.infer<typeof auditQuerySchema>;
export type CreateTenantMedicineInput = z.infer<typeof createTenantMedicineSchema>;
export type CreateSupplierInput = z.infer<typeof createSupplierSchema>;
export type SupplierPaymentInput = z.infer<typeof supplierPaymentSchema>;
export type CreatePurchaseOrderInput = z.infer<typeof createPurchaseOrderSchema>;
export type CreateGrnInput = z.infer<typeof createGrnSchema>;
export type CreateCustomerInput = z.infer<typeof createCustomerSchema>;
export type UpdateCustomerConsentInput = z.infer<typeof updateCustomerConsentSchema>;
export type StockAdjustmentInput = z.infer<typeof stockAdjustmentSchema>;
export type CreateStockTransferInput = z.infer<typeof createStockTransferSchema>;
export type CreatePosInvoiceInput = z.infer<typeof createPosInvoiceSchema>;
export type PosSyncBatchInput = z.infer<typeof posSyncBatchSchema>;
export type CreateSalesReturnInput = z.infer<typeof createSalesReturnSchema>;

// ============================================================================
// PHASE 4: GLOBAL MEDICINE CATALOG, INGESTION & INTELLIGENCE
// ============================================================================

export const catalogIngredientInputSchema = z.object({
  innName: z.string().trim().min(2).max(160),
  saltName: z.string().trim().max(160).optional(),
  strengthValue: z.coerce.number().positive().max(1000000),
  strengthUnit: z.string().trim().min(1).max(24),
  atcCode: z.string().trim().max(16).optional(),
  therapeuticClass: z.string().trim().max(120).optional(),
  isNlemEssential: z.boolean().default(false),
});

export const catalogSourceNameEnum = z.enum([
  'CDSCO',
  'NPPA',
  'NLEM',
  'DRUGSETU',
  'MIMS',
  'MANUAL_CURATION',
  'OPENFDA',
  'RXNORM',
  'DAILYMED',
  'PUBCHEM',
  'JAN_AUSHADHI',
  'OPENSOURCE_DATASET',
]);

export const fetchPublicCatalogSchema = z.object({
  provider: z.enum(['OPENFDA', 'RXNORM', 'DAILYMED', 'PUBCHEM']),
  query: z.string().trim().min(2).max(120),
  limit: z.coerce.number().int().min(1).max(15).default(5),
});

export const bulkImportCatalogSchema = z.object({
  sourceName: z.enum(['CDSCO', 'NPPA', 'NLEM', 'JAN_AUSHADHI', 'OPENSOURCE_DATASET', 'MANUAL_CURATION']),
  sourceLicense: z.string().trim().max(120).optional(),
  sourceUrl: z.string().trim().url().max(500).optional(),
  records: z
    .array(
      z.object({
        sourceRecordId: z.string().trim().min(1).max(120),
        brandName: z.string().trim().min(2).max(160),
        manufacturerName: z.string().trim().min(2).max(180).default('Unverified Manufacturer'),
        innName: z.string().trim().min(2).max(160),
        saltName: z.string().trim().max(160).optional(),
        strengthValue: z.coerce.number().positive().max(1000000).default(1),
        strengthUnit: z.string().trim().min(1).max(20).default('unit'),
        dosageForm: z.string().trim().min(2).max(60).default('Tablet'),
        route: z.string().trim().min(2).max(60).default('Oral'),
        releaseCharacteristic: z.enum(['IR', 'SR', 'XR', 'ER', 'DR', 'MD', 'CR']).default('IR'),
        scheduleClass: z.enum(['OTC', 'H', 'H1', 'X', 'G', 'NDPS', 'C_C1']).default('OTC'),
        packLabel: z.string().trim().min(2).max(80).default('Strip of 10'),
        unitsPerPack: z.coerce.number().int().min(1).max(1000).default(10),
        mrpReference: z.coerce.number().positive().max(1000000).optional(),
        nppaCeilingPrice: z.coerce.number().positive().max(1000000).optional(),
        isNlemScheduled: z.boolean().default(false),
        therapeuticClass: z.string().trim().max(120).optional(),
      }),
    )
    .min(1)
    .max(200),
});

export const submitCatalogCandidateSchema = z.object({
  sourceName: catalogSourceNameEnum,
  sourceRecordId: z.string().trim().min(1).max(120),
  sourceUrl: z.string().trim().url().max(500).optional(),
  brandName: z.string().trim().min(2).max(160),
  manufacturerName: z.string().trim().min(2).max(180),
  marketerName: z.string().trim().max(180).optional(),
  dosageForm: z.string().trim().min(2).max(60),
  route: z.string().trim().min(2).max(60).default('Oral'),
  releaseCharacteristic: z.enum(['IR', 'SR', 'XR', 'ER', 'DR', 'MD', 'CR']).default('IR'),
  scheduleClass: z.enum(['OTC', 'H', 'H1', 'X', 'G', 'NDPS', 'C_C1']).default('OTC'),
  isBanned: z.boolean().default(false),
  banNotificationRef: z.string().trim().max(200).optional(),
  packLabel: z.string().trim().min(2).max(80).default('Strip of 10'),
  unitsPerPack: z.coerce.number().int().min(1).max(1000).default(10),
  gtinBarcode: z.string().trim().min(8).max(64).optional(),
  hsnCode: z.string().trim().regex(/^[0-9]{4,8}$/).default('3004'),
  defaultGstRate: z.coerce.number().min(0).max(28).default(12),
  mrpReference: z.coerce.number().positive().max(1000000).optional(),
  nppaCeilingPrice: z.coerce.number().positive().max(1000000).optional(),
  isNlemScheduled: z.boolean().default(false),
  ingredients: z.array(catalogIngredientInputSchema).min(1).max(12),
});

export const reviewCatalogCandidateSchema = z.object({
  decision: z.enum(['APPROVE', 'REJECT']),
  reviewNotes: z.string().trim().max(500).optional(),
});

export const linkTenantMedicineCatalogSchema = z.object({
  catalogPackId: z.string().uuid(),
});

export type SubmitCatalogCandidateInput = z.infer<typeof submitCatalogCandidateSchema>;
export type ReviewCatalogCandidateInput = z.infer<typeof reviewCatalogCandidateSchema>;
export type LinkTenantMedicineCatalogInput = z.infer<typeof linkTenantMedicineCatalogSchema>;

// ============================================================================
// PHASE 5: DOCUMENT INTELLIGENCE, PRESCRIPTIONS, EMAIL/GMAIL & WHATSAPP
// ============================================================================

export const extractedInvoiceItemSchema = z.object({
  rawMedicineName: z.string().trim().min(1).max(200),
  matchedTenantMedicineId: z.string().uuid().optional().nullable(),
  matchedCatalogPackId: z.string().uuid().optional().nullable(),
  batchNumber: z.string().trim().min(1).max(60).toUpperCase(),
  expiryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  billedQtyUnits: z.coerce.number().int().min(1).max(1000000),
  freeQtyUnits: z.coerce.number().int().min(0).max(1000000).default(0),
  purchaseRatePerUnit: z.coerce.number().nonnegative().max(1000000),
  mrpPerUnit: z.coerce.number().positive().max(1000000),
  discountPct: z.coerce.number().min(0).max(100).default(0),
  gstRate: z.coerce.number().min(0).max(28).default(12),
});

export const approveDocumentToGrnSchema = z.object({
  supplierId: z.string().uuid(),
  supplierInvoiceNo: z.string().trim().min(1).max(60),
  supplierInvoiceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  items: z.array(extractedInvoiceItemSchema).min(1).max(250),
});

export const createPrescriptionSchema = z.object({
  customerId: z.string().uuid().optional(),
  patientName: z.string().trim().min(2).max(120),
  prescriberName: z.string().trim().min(2).max(120),
  prescriberRegNo: z.string().trim().max(60).optional(),
  rxDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  notes: z.string().trim().max(500).optional(),
  items: z
    .array(
      z.object({
        rawText: z.string().trim().min(1).max(200),
        tenantMedicineId: z.string().uuid().optional(),
        activeIngredientHint: z.string().trim().max(160).optional(),
        strengthText: z.string().trim().max(60).optional(),
        quantityUnits: z.coerce.number().int().min(1).max(10000).optional(),
        dosageInstructions: z.string().trim().max(240).optional(),
        isIllegible: z.boolean().default(false),
      }),
    )
    .min(1)
    .max(50),
});

export const verifyPrescriptionSchema = z.object({
  decision: z.enum(['VERIFIED', 'REJECTED']),
  pharmacistNotes: z.string().trim().max(500).optional(),
});

export const updateEmailForwardingSchema = z.object({
  allowedSenderDomains: z.array(z.string().trim().toLowerCase().max(120)).max(50),
});

export const inboundEmailWebhookSchema = z.object({
  recipientAddress: z.string().trim().email(),
  senderEmail: z.string().trim().email(),
  subject: z.string().trim().max(300),
  attachmentFilename: z.string().trim().min(1).max(200),
  attachmentMimeType: z.string().trim().min(3).max(100),
  attachmentBase64: z.string().min(4).max(10_000_000),
});

export const sendWhatsAppMessageSchema = z.object({
  customerId: z.string().uuid(),
  category: z.enum(['TRANSACTIONAL', 'MARKETING_REFILL']),
  templateName: z.string().trim().min(2).max(100),
  bodyPreview: z.string().trim().min(2).max(500),
});

export const whatsAppInboundWebhookSchema = z.object({
  fromPhone: z.string().trim().regex(/^[6-9][0-9]{9}$/),
  messageText: z.string().trim().min(1).max(500),
});

export type ApproveDocumentToGrnInput = z.infer<typeof approveDocumentToGrnSchema>;
export type CreatePrescriptionInput = z.infer<typeof createPrescriptionSchema>;
export type VerifyPrescriptionInput = z.infer<typeof verifyPrescriptionSchema>;
export type UpdateEmailForwardingInput = z.infer<typeof updateEmailForwardingSchema>;
export type InboundEmailWebhookInput = z.infer<typeof inboundEmailWebhookSchema>;
export type SendWhatsAppMessageInput = z.infer<typeof sendWhatsAppMessageSchema>;
export type WhatsAppInboundWebhookInput = z.infer<typeof whatsAppInboundWebhookSchema>;

// ============================================================================
// PHASE 6: AI PHARMACY ASSISTANT, SMART STOCK BI & EDUCATIONAL REFERENCE
// ============================================================================

export const aiQuerySchema = z.object({
  query: z.string().trim().min(2).max(1000),
  branchId: z.string().uuid().optional(),
});

export const forecastQuerySchema = z.object({
  lookbackDays: z.coerce.number().int().min(7).max(365).default(30),
  horizonDays: z.coerce.number().int().min(7).max(90).default(14),
});

export const upsertMedicalConditionSchema = z.object({
  slug: z.string().trim().min(2).max(120).regex(/^[a-z0-9-]+$/),
  name: z.string().trim().min(2).max(160),
  icd10Code: z.string().trim().max(16).optional(),
  category: z.string().trim().min(2).max(80),
  summary: z.string().trim().min(10).max(4000),
  types: z.array(z.string().trim().min(1).max(120)).max(20).default([]),
  medicineCategories: z.array(z.string().trim().min(1).max(200)).max(20).default([]),
  guidelinesSummary: z.string().trim().min(10).max(4000),
  safetyWarnings: z.array(z.string().trim().min(2).max(300)).max(20).default([]),
  clinicalResources: z
    .array(
      z.object({
        title: z.string().trim().min(2).max(160),
        url: z.string().trim().url().max(500),
      }),
    )
    .max(10)
    .default([]),
  sourceReference: z.string().trim().min(2).max(200),
});

export const upsertMonographSchema = z.object({
  entityType: z.enum(['INGREDIENT', 'REGULATORY_NOTICE', 'FAQ']),
  title: z.string().trim().min(3).max(200),
  content: z.string().trim().min(10).max(8000),
  sourceName: z.string().trim().min(2).max(80),
  sourceUrl: z.string().trim().url().max(500).optional(),
});

export type AiQueryInput = z.infer<typeof aiQuerySchema>;
export type ForecastQueryInput = z.infer<typeof forecastQuerySchema>;
export type UpsertMedicalConditionInput = z.infer<typeof upsertMedicalConditionSchema>;
export type UpsertMonographInput = z.infer<typeof upsertMonographSchema>;

// ============================================================================
// PHASE 7: UNIVERSAL WINDOWS MIGRATION AGENT & RECONCILIATION
// ============================================================================

export const legacyErpTypeSchema = z.enum([
  'MARG_ERP',
  'SWIL_RETAILGRAPH',
  'MEDISOFT',
  'GENERIC_SQL',
  'CSV_EXCEL',
  'VENDOR_EXPORT',
]);

export const migrationExtractionMethodSchema = z.enum([
  'DIRECT_DB_READONLY',
  'DESKTOP_RPA_UIA',
  'SCREEN_OCR',
  'DOCUMENT_EXTRACT',
  'VENDOR_ASSISTED',
]);

export const migrationRecoveryClassSchema = z.enum([
  'FULLY_RECOVERED',
  'PARTIALLY_RECOVERED',
  'RECONSTRUCTED',
  'REQUIRES_REVIEW',
  'UNAVAILABLE',
]);

export const createMigrationPairingSchema = z.object({
  sourceSoftware: legacyErpTypeSchema.default('MARG_ERP'),
  extractionMethod: migrationExtractionMethodSchema.default('DIRECT_DB_READONLY'),
});

export const pairMigrationAgentSchema = z.object({
  pairingCode: z.string().trim().min(6).max(32),
  agentHostname: z.string().trim().min(1).max(120),
  sourceSoftware: legacyErpTypeSchema.optional(),
  extractionMethod: migrationExtractionMethodSchema.optional(),
});

export const migrationMedicineRowSchema = z.object({
  localSku: z.string().trim().min(1).max(40),
  brandName: z.string().trim().min(1).max(160),
  genericComposition: z.string().trim().max(300).default('Unverified Composition'),
  manufacturerName: z.string().trim().max(160).optional(),
  hsnCode: z.string().trim().max(12).default('3004'),
  gstRate: z.coerce.number().min(0).max(28).default(12),
  scheduleClass: z.enum(['OTC', 'H', 'H1', 'X', 'G', 'NDPS', 'C_C1']).default('OTC'),
});

export const migrationBatchRowSchema = z.object({
  localSku: z.string().trim().min(1).max(40),
  batchNumber: z.string().trim().min(1).max(60).toUpperCase(),
  expiryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  qtyUnits: z.coerce.number().int().min(0).max(10_000_000),
  purchaseRate: z.coerce.number().nonnegative().max(1_000_000),
  mrp: z.coerce.number().positive().max(1_000_000),
});

export const migrationSupplierRowSchema = z.object({
  name: z.string().trim().min(1).max(160),
  gstin: z.string().trim().max(15).optional(),
  phone: z.string().trim().max(20).optional(),
  stateCode: z.string().trim().regex(/^[0-9]{2}$/).default('27'),
  outstandingBalance: z.coerce.number().nonnegative().default(0),
});

export const migrationCustomerRowSchema = z.object({
  fullName: z.string().trim().min(1).max(120),
  phone: z.string().trim().regex(/^[6-9][0-9]{9}$/),
  address: z.string().trim().max(300).optional(),
});

export const uploadMigrationChunkSchema = z.object({
  chunkSeq: z.coerce.number().int().min(1).max(100_000),
  idempotencyKey: z.string().uuid(),
  entityType: z.enum(['MEDICINES', 'BATCHES', 'SUPPLIERS', 'CUSTOMERS']),
  sha256Hash: z.string().trim().length(64).optional(),
  rows: z.array(z.record(z.string(), z.unknown())).min(1).max(1000),
});

export const finalizeMigrationPreviewSchema = z.object({
  sourceCounts: z.object({
    medicines: z.coerce.number().int().nonnegative().default(0),
    batches: z.coerce.number().int().nonnegative().default(0),
    suppliers: z.coerce.number().int().nonnegative().default(0),
    customers: z.coerce.number().int().nonnegative().default(0),
  }),
  domains: z
    .array(
      z.object({
        domain: z.string().trim().min(2).max(80),
        classification: migrationRecoveryClassSchema,
        notes: z.string().trim().max(300).optional(),
      }),
    )
    .max(20)
    .default([]),
});

export type CreateMigrationPairingInput = z.infer<typeof createMigrationPairingSchema>;
export type PairMigrationAgentInput = z.infer<typeof pairMigrationAgentSchema>;
export type UploadMigrationChunkInput = z.infer<typeof uploadMigrationChunkSchema>;
export type FinalizeMigrationPreviewInput = z.infer<typeof finalizeMigrationPreviewSchema>;
