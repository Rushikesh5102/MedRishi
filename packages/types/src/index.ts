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

export type MedicineScheduleClass = 'OTC' | 'H' | 'H1' | 'X' | 'G' | 'NDPS' | 'C_C1';

export type LicenseFormType = 'FORM_20' | 'FORM_21' | 'FORM_20F' | 'FORM_20B' | 'FORM_21B' | 'NDPS';

export type PaymentMethod = 'CASH' | 'UPI' | 'CARD' | 'CREDIT_ACCOUNT' | 'CREDIT_NOTE';

export type StockMovementType =
  | 'OPENING'
  | 'PURCHASE_GRN'
  | 'SALE_POS'
  | 'SALE_RETURN'
  | 'PURCHASE_RETURN'
  | 'TRANSFER_OUT'
  | 'TRANSFER_IN'
  | 'ADJUSTMENT_DAMAGE'
  | 'ADJUSTMENT_EXPIRED'
  | 'ADJUSTMENT_AUDIT';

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

export interface BranchSummaryDto {
  id: string;
  code: string;
  name: string;
  gstin: string | null;
  stateCode: string;
  city: string;
  isActive: boolean;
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

export interface PosSnapshotBatch {
  id: string;
  tenantMedicineId: string;
  batchNumber: string;
  expiryDate: string;
  mrp: number;
  purchaseRate: number;
  currentQtyUnits: number;
  isQuarantined: boolean;
}

export interface PosSnapshotMedicine {
  id: string;
  localSku: string;
  barcode: string | null;
  brandName: string;
  genericComposition: string;
  manufacturerName: string | null;
  dosageForm: string;
  packLabel: string;
  unitsPerPack: number;
  hsnCode: string;
  gstRate: number;
  scheduleClass: MedicineScheduleClass;
  rackLocation: string | null;
  batches: PosSnapshotBatch[];
}

export interface PosBranchSnapshot {
  branchId: string;
  branchCode: string;
  branchName: string;
  stateCode: string;
  gstin: string | null;
  activeLicenses: LicenseFormType[];
  snapshotGeneratedAt: string;
  medicines: PosSnapshotMedicine[];
}

export type CatalogVerificationStatus = 'VERIFIED' | 'PENDING_REVIEW' | 'DISPUTED' | 'DEPRECATED';

export type CatalogSourceName =
  | 'CDSCO'
  | 'NPPA'
  | 'NLEM'
  | 'DRUGSETU'
  | 'MIMS'
  | 'MANUAL_CURATION'
  | 'OPENFDA'
  | 'RXNORM'
  | 'DAILYMED'
  | 'PUBCHEM'
  | 'JAN_AUSHADHI'
  | 'OPENSOURCE_DATASET';

export type ReleaseCharacteristic = 'IR' | 'SR' | 'XR' | 'ER' | 'DR' | 'MD' | 'CR';

export interface CompositionIngredientInput {
  innName: string;
  saltName?: string | null;
  strengthValue: number;
  strengthUnit: string;
}

export interface IntelligenceInInventoryItem {
  category: 'IN_INVENTORY';
  tenantMedicineId: string;
  catalogPackId: string | null;
  brandName: string;
  genericComposition: string;
  manufacturerName: string | null;
  dosageForm: string;
  packLabel: string;
  scheduleClass: MedicineScheduleClass;
  totalAvailableUnits: number;
  stockStatus: 'IN_STOCK' | 'LOW_STOCK';
  batches: Array<{
    batchId: string;
    batchNumber: string;
    expiryDate: string;
    availableUnits: number;
    mrp: number;
  }>;
}

export interface IntelligenceCatalogItem {
  catalogPackId: string;
  productId: string;
  formulationId: string;
  brandName: string;
  compositionSummary: string;
  dosageForm: string;
  route: string;
  releaseCharacteristic: ReleaseCharacteristic;
  manufacturerName: string;
  marketerName: string | null;
  packLabel: string;
  unitsPerPack: number;
  gtinBarcode: string | null;
  mrpReference: number | null;
  nppaCeilingPrice: number | null;
  isNlemScheduled: boolean;
  scheduleClass: MedicineScheduleClass;
  isBanned: boolean;
  verificationStatus: CatalogVerificationStatus;
  varianceReasons?: string[];
  regulatoryNotice?: string;
}

export interface MedicineIntelligenceSearchResponse {
  query: string;
  branchId: string;
  inInventory: IntelligenceInInventoryItem[];
  globalNotInInventory: IntelligenceCatalogItem[];
  relatedCompositionMatches: IntelligenceCatalogItem[];
  therapeuticAlternatives: IntelligenceCatalogItem[];
  substitutionPolicyNotice: string;
}

export type DocumentType =
  | 'PURCHASE_INVOICE'
  | 'PRESCRIPTION'
  | 'DELIVERY_NOTE'
  | 'SUPPLIER_STATEMENT'
  | 'PAYMENT_RECEIPT';

export type DocumentSourceChannel = 'MANUAL_UPLOAD' | 'EMAIL_FORWARD' | 'GMAIL_OAUTH';

export type DocumentJobStatus =
  | 'QUEUED'
  | 'EXTRACTED'
  | 'NEEDS_REVIEW'
  | 'APPROVED_TO_GRN'
  | 'REJECTED';

export interface ExtractedInvoiceLineItem {
  rawMedicineName: string;
  matchedTenantMedicineId?: string | null;
  matchedCatalogPackId?: string | null;
  matchedBrandName?: string | null;
  batchNumber: string;
  expiryDate: string;
  billedQtyUnits: number;
  freeQtyUnits: number;
  purchaseRatePerUnit: number;
  mrpPerUnit: number;
  discountPct: number;
  gstRate: number;
  lineTotal: number;
  confidence: number;
  mathValid: boolean;
}

export interface PrescriptionSafetyWarning {
  severity: 'HIGH' | 'MEDIUM' | 'INFO';
  code: 'PATIENT_ALLERGY_MATCH' | 'DUPLICATE_ACTIVE_INGREDIENT' | 'SCHEDULE_CONTROLLED' | 'ILLEGIBLE_FIELD';
  message: string;
}

// ============================================================================
// PHASE 6: AI PHARMACY ASSISTANT, SMART STOCK BI & EDUCATIONAL REFERENCE
// ============================================================================

export type AiProviderMode = 'DETERMINISTIC_LOCAL' | 'OPENAI' | 'ANTHROPIC' | 'GEMINI' | 'LOCAL_VLLM';

export type AiQueryIntent =
  | 'OUT_OF_STOCK'
  | 'LOW_STOCK'
  | 'EXPIRING_STOCK'
  | 'DEAD_STOCK'
  | 'BRANCH_STOCK'
  | 'SALES_SUMMARY'
  | 'TOP_SELLING'
  | 'SUPPLIER_PAYABLES'
  | 'MEDICINE_REFERENCE'
  | 'DISEASE_REFERENCE'
  | 'GENERAL_FALLBACK';

export interface AiCitation {
  sourceType: 'TENANT_INVENTORY' | 'TENANT_SALES' | 'TENANT_PURCHASES' | 'GLOBAL_CATALOG' | 'REGULATORY_MONOGRAPH' | 'DISEASE_REFERENCE';
  label: string;
  referenceId?: string;
  verified: boolean;
}

export interface AiQueryResponse {
  queryId: string;
  intent: AiQueryIntent;
  providerUsed: AiProviderMode;
  confidenceScore: number;
  answer: string;
  citations: AiCitation[];
  structuredData: Record<string, unknown> | Array<Record<string, unknown>> | null;
  safetyDisclaimer?: string;
  createdAt: string;
}

export interface DemandForecastItem {
  tenantMedicineId: string;
  brandName: string;
  genericComposition: string;
  currentAvailableUnits: number;
  avgDailySalesUnits: number;
  lookbackDays: number;
  forecastHorizonDays: number;
  predictedDemandUnits: number;
  confidenceIntervalLow: number;
  confidenceIntervalHigh: number;
  confidenceScore: number;
  suggestedReorderUnits: number;
  daysOfCoverRemaining: number | null;
  assumptions: string;
  requiresHumanApproval: true;
}

export interface DeadStockItem {
  tenantMedicineId: string;
  brandName: string;
  genericComposition: string;
  availableUnits: number;
  stockValueAtCost: number;
  daysSinceLastSale: number | null;
  nearestExpiryDate: string | null;
}

export interface ProfitabilitySummaryItem {
  tenantMedicineId: string;
  brandName: string;
  unitsSold: number;
  revenue: number;
  estimatedCost: number;
  grossProfit: number;
  grossMarginPct: number;
}

export interface SmartBiDashboardResponse {
  branchId: string;
  generatedAt: string;
  lookbackDays: number;
  forecastHorizonDays: number;
  forecasts: DemandForecastItem[];
  deadStock: DeadStockItem[];
  topProfitableProducts: ProfitabilitySummaryItem[];
  branchComparison: Array<{
    branchId: string;
    branchName: string;
    revenue30d: number;
    stockValuationAtCost: number;
    expiringWithin60DaysCount: number;
  }>;
  assumptionsSummary: string;
}

export interface MedicalConditionReferenceDto {
  id: string;
  slug: string;
  name: string;
  icd10Code: string | null;
  category: string;
  summary: string;
  types: string[];
  medicineCategories: string[];
  guidelinesSummary: string;
  safetyWarnings: string[];
  clinicalResources: Array<{ title: string; url: string }>;
  isVerified: boolean;
  sourceReference: string;
  nonPrescriptiveNotice: string;
}

// ============================================================================
// PHASE 7: UNIVERSAL WINDOWS MIGRATION AGENT & RECONCILIATION
// ============================================================================

export type LegacyErpType =
  | 'MARG_ERP'
  | 'SWIL_RETAILGRAPH'
  | 'MEDISOFT'
  | 'GENERIC_SQL'
  | 'CSV_EXCEL'
  | 'VENDOR_EXPORT';

export type MigrationExtractionMethod =
  | 'DIRECT_DB_READONLY'
  | 'DESKTOP_RPA_UIA'
  | 'SCREEN_OCR'
  | 'DOCUMENT_EXTRACT'
  | 'VENDOR_ASSISTED';

export type MigrationRecoveryClass =
  | 'FULLY_RECOVERED'
  | 'PARTIALLY_RECOVERED'
  | 'RECONSTRUCTED'
  | 'REQUIRES_REVIEW'
  | 'UNAVAILABLE';

export type MigrationSessionStatus =
  | 'PAIRED'
  | 'STAGING'
  | 'PREVIEW_READY'
  | 'COMMITTED'
  | 'ROLLED_BACK'
  | 'FAILED';

export type MigrationEntityType = 'MEDICINES' | 'BATCHES' | 'SUPPLIERS' | 'CUSTOMERS';

export interface MigrationDomainStatus {
  domain: string;
  classification: MigrationRecoveryClass;
  sourceCount: number;
  stagedCount: number;
  importedCount: number;
  notes?: string;
}

export interface MigrationReconciliationReport {
  sessionId: string;
  sourceSoftware: LegacyErpType;
  extractionMethod: MigrationExtractionMethod;
  status: MigrationSessionStatus;
  agentHostname: string | null;
  lastCheckpointChunkSeq: number;
  domains: MigrationDomainStatus[];
  totals: {
    sourceMedicines: number;
    stagedMedicines: number;
    importedMedicines: number;
    sourceBatches: number;
    stagedBatches: number;
    importedBatches: number;
    sourceSuppliers: number;
    stagedSuppliers: number;
    importedSuppliers: number;
    sourceCustomers: number;
    stagedCustomers: number;
    importedCustomers: number;
  };
  committedAt: string | null;
  rolledBackAt: string | null;
  createdAt: string;
}


