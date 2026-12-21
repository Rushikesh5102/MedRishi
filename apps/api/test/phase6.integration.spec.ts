import { config as loadDotenv } from 'dotenv';
import { resolve } from 'node:path';
loadDotenv({ path: resolve(__dirname, '../../../.env') });

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { generateUuidV7 } from '@medrishi/shared';
import { AppModule } from '../dist/app.module.js';
import { configureApp } from '../dist/app.factory.js';

describe('Phase 6 AI Pharmacy Assistant, Smart Stock BI & Educational Disease Reference', () => {
  let app: INestApplication;
  const suffix = Date.now().toString(36);

  let platformToken = '';
  let orgAOwnerToken = '';
  let orgACashierToken = '';
  let orgBOwnerToken = '';
  let orgABranchId = '';
  let supplierId = '';
  let fastMedId = '';
  let deadMedId = '';

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();

    const pLogin = await request(app.getHttpServer())
      .post('/api/v1/platform/auth/login')
      .send({
        email: process.env.SEED_PLATFORM_ADMIN_EMAIL ?? 'platform-admin@medrishi.local',
        password: process.env.SEED_PLATFORM_ADMIN_PASSWORD ?? 'MedRishi@Platform2026!',
      })
      .expect(200);
    platformToken = pLogin.body.data.accessToken;

    // Provision Org A
    const createOrgA = await request(app.getHttpServer())
      .post('/api/v1/platform/organizations')
      .set('Authorization', `Bearer ${platformToken}`)
      .send({
        name: `Phase6 OrgA ${suffix}`,
        legalEntityName: `Phase6 Pharmacy A Pvt Ltd ${suffix}`,
        slug: `p6-orga-${suffix}`,
        planCode: 'GROWTH',
        initialBranch: {
          code: 'P6A1',
          name: 'Phase6 Main A',
          stateCode: '27',
          city: 'Pune',
          addressLine1: '101 MG Road',
          pincode: '411001',
        },
        ownerUser: {
          fullName: 'Phase6 Owner A',
          email: `p6.owner.a.${suffix}@test.local`,
          password: 'Password@123',
        },
      })
      .expect(201);
    orgABranchId = createOrgA.body.data.branches[0].id;

    const loginA = await request(app.getHttpServer())
      .post('/api/v1/app/auth/login')
      .send({
        organizationSlug: `p6-orga-${suffix}`,
        email: `p6.owner.a.${suffix}@test.local`,
        password: 'Password@123',
      })
      .expect(200);
    orgAOwnerToken = loginA.body.data.accessToken;

    // Provision Org B for cross-tenant isolation test
    await request(app.getHttpServer())
      .post('/api/v1/platform/organizations')
      .set('Authorization', `Bearer ${platformToken}`)
      .send({
        name: `Phase6 OrgB ${suffix}`,
        legalEntityName: `Phase6 Pharmacy B Pvt Ltd ${suffix}`,
        slug: `p6-orgb-${suffix}`,
        planCode: 'GROWTH',
        initialBranch: {
          code: 'P6B1',
          name: 'Phase6 Main B',
          stateCode: '27',
          city: 'Mumbai',
          addressLine1: '202 Colaba',
          pincode: '400001',
        },
        ownerUser: {
          fullName: 'Phase6 Owner B',
          email: `p6.owner.b.${suffix}@test.local`,
          password: 'Password@123',
        },
      })
      .expect(201);

    const loginB = await request(app.getHttpServer())
      .post('/api/v1/app/auth/login')
      .send({
        organizationSlug: `p6-orgb-${suffix}`,
        email: `p6.owner.b.${suffix}@test.local`,
        password: 'Password@123',
      })
      .expect(200);
    orgBOwnerToken = loginB.body.data.accessToken;

    // Create limited Cashier in Org A (only sales.create, no inventory.view or reports.view)
    const rolesRes = await request(app.getHttpServer())
      .get('/api/v1/app/roles')
      .set('Authorization', `Bearer ${orgAOwnerToken}`)
      .expect(200);
    const cashierRole = (rolesRes.body.data.roles as Array<{ id: string; code: string }>).find(
      (r) => r.code === 'CASHIER',
    )!;

    await request(app.getHttpServer())
      .post('/api/v1/app/employees')
      .set('Authorization', `Bearer ${orgAOwnerToken}`)
      .send({
        fullName: 'Phase6 Cashier',
        email: `p6.cashier.${suffix}@test.local`,
        password: 'Password@123',
        branchAccessScope: 'ASSIGNED_BRANCHES',
        roleId: cashierRole.id,
        branchIds: [orgABranchId],
      })
      .expect(201);

    const loginCashier = await request(app.getHttpServer())
      .post('/api/v1/app/auth/login')
      .send({
        organizationSlug: `p6-orga-${suffix}`,
        email: `p6.cashier.${suffix}@test.local`,
        password: 'Password@123',
      })
      .expect(200);
    orgACashierToken = loginCashier.body.data.accessToken;

    // Seed Supplier, 2 Medicines, GRN stock, and 1 POS sale in Org A
    const supRes = await request(app.getHttpServer())
      .post('/api/v1/app/suppliers')
      .set('Authorization', `Bearer ${orgAOwnerToken}`)
      .send({
        name: `Phase6 Distributor ${suffix}`,
        gstin: '27AABCU9603R1ZM',
        phone: '9876543210',
        stateCode: '27',
      })
      .expect(201);
    supplierId = supRes.body.data.id;

    const fastMedRes = await request(app.getHttpServer())
      .post('/api/v1/app/medicines')
      .set('Authorization', `Bearer ${orgAOwnerToken}`)
      .send({
        localSku: `P6-FAST-${suffix}`,
        brandName: `Dolo-650 P6 ${suffix}`,
        genericComposition: 'Paracetamol 650mg',
        scheduleClass: 'OTC',
        hsnCode: '3004',
        gstRate: 12,
        minStockLevel: 15,
      })
      .expect(201);
    fastMedId = fastMedRes.body.data.id;

    const deadMedRes = await request(app.getHttpServer())
      .post('/api/v1/app/medicines')
      .set('Authorization', `Bearer ${orgAOwnerToken}`)
      .send({
        localSku: `P6-DEAD-${suffix}`,
        brandName: `SlowStock-500 P6 ${suffix}`,
        genericComposition: 'Calcium Carbonate 500mg',
        scheduleClass: 'OTC',
        hsnCode: '3004',
        gstRate: 12,
        minStockLevel: 5,
      })
      .expect(201);
    deadMedId = deadMedRes.body.data.id;

    // Receive GRN for both medicines
    await request(app.getHttpServer())
      .post('/api/v1/app/purchases/grns')
      .set('Authorization', `Bearer ${orgAOwnerToken}`)
      .set('X-Branch-Id', orgABranchId)
      .set('Idempotency-Key', generateUuidV7())
      .send({
        supplierId,
        supplierInvoiceNo: `P6-INV-${suffix}`,
        supplierInvoiceDate: '2026-12-18',
        items: [
          {
            tenantMedicineId: fastMedId,
            batchNumber: `P6FAST01`,
            expiryDate: '2027-12-31',
            billedQtyUnits: 20,
            freeQtyUnits: 0,
            purchaseRatePerUnit: 2,
            mrpPerUnit: 5,
            discountPct: 0,
            gstRate: 12,
          },
          {
            tenantMedicineId: deadMedId,
            batchNumber: `P6DEAD01`,
            expiryDate: '2027-06-30',
            billedQtyUnits: 30,
            freeQtyUnits: 0,
            purchaseRatePerUnit: 10,
            mrpPerUnit: 15,
            discountPct: 0,
            gstRate: 12,
          },
        ],
      })
      .expect(201);

    // Sell 12 units of fastMed via POS so fastMed has sales & deadMed has 0 sales
    await request(app.getHttpServer())
      .post('/api/v1/app/pos/invoices')
      .set('Authorization', `Bearer ${orgAOwnerToken}`)
      .set('X-Branch-Id', orgABranchId)
      .send({
        clientTxnUuid: generateUuidV7(),
        items: [
          {
            tenantMedicineId: fastMedId,
            quantityUnits: 12,
            unitSellingPrice: 4.5,
          },
        ],
        payments: [{ method: 'CASH', amount: 54 }],
      })
      .expect(201);
  });

  afterAll(async () => {
    await app.close();
  });

  it('reports deterministic AI provider status and non-prescriptive educational disease references', async () => {
    const statusRes = await request(app.getHttpServer())
      .get('/api/v1/app/ai/status')
      .set('Authorization', `Bearer ${orgAOwnerToken}`)
      .expect(200);

    expect(statusRes.body.data.configuredProvider).toBe('DETERMINISTIC_LOCAL');
    expect(statusRes.body.data.externalLlmEnabled).toBe(false);

    const condRes = await request(app.getHttpServer())
      .get('/api/v1/app/conditions?q=Diabetes')
      .set('Authorization', `Bearer ${orgAOwnerToken}`)
      .expect(200);

    expect(condRes.body.data.length).toBeGreaterThanOrEqual(1);
    const dm = condRes.body.data[0];
    expect(dm.slug).toBe('type-2-diabetes-mellitus');
    expect(dm.nonPrescriptiveNotice).toContain('Educational reference only');
    expect(dm.medicineCategories.length).toBeGreaterThan(0);
    expect(dm.safetyWarnings.length).toBeGreaterThan(0);
  });

  it('answers permission-aware NL queries with citations and enforces RBAC + cross-tenant RLS isolation', async () => {
    // 1. Owner queries sales summary
    const salesQ = await request(app.getHttpServer())
      .post(`/api/v1/app/branches/${orgABranchId}/ai/query`)
      .set('Authorization', `Bearer ${orgAOwnerToken}`)
      .send({ query: 'What are our last 30 days sales?' })
      .expect(201);

    expect(salesQ.body.data.intent).toBe('SALES_SUMMARY');
    expect(salesQ.body.data.providerUsed).toBe('DETERMINISTIC_LOCAL');
    expect(salesQ.body.data.citations.length).toBeGreaterThan(0);
    expect(salesQ.body.data.structuredData.invoiceCount30d).toBe(1);

    // 2. Owner queries regulatory monograph
    const regQ = await request(app.getHttpServer())
      .post(`/api/v1/app/branches/${orgABranchId}/ai/query`)
      .set('Authorization', `Bearer ${orgAOwnerToken}`)
      .send({ query: 'Explain CDSCO Schedule H1 compliance' })
      .expect(201);

    expect(regQ.body.data.intent).toBe('MEDICINE_REFERENCE');
    expect(regQ.body.data.citations.some((c: { sourceType: string }) => c.sourceType === 'REGULATORY_MONOGRAPH')).toBe(
      true,
    );

    // 3. Cashier lacks purchase.view and reports.view -> 403 AI_PERMISSION_DENIED
    const deniedRes = await request(app.getHttpServer())
      .post(`/api/v1/app/branches/${orgABranchId}/ai/query`)
      .set('Authorization', `Bearer ${orgACashierToken}`)
      .send({ query: 'Show outstanding supplier payables' })
      .expect(403);
    expect(deniedRes.body.error.code).toBe('AI_PERMISSION_DENIED');

    // 4. Org B cannot see Org A's AI query history (RLS)
    const orgBHist = await request(app.getHttpServer())
      .get('/api/v1/app/ai/history')
      .set('Authorization', `Bearer ${orgBOwnerToken}`)
      .expect(200);
    expect(orgBHist.body.data).toEqual([]);
  });

  it('computes Smart Stock BI forecasts with confidence intervals, dead stock, profitability & RBAC gating', async () => {
    // Cashier blocked by reports.view
    await request(app.getHttpServer())
      .get(`/api/v1/app/branches/${orgABranchId}/analytics/bi`)
      .set('Authorization', `Bearer ${orgACashierToken}`)
      .expect(403);

    const biRes = await request(app.getHttpServer())
      .get(`/api/v1/app/branches/${orgABranchId}/analytics/bi?lookbackDays=30&horizonDays=14`)
      .set('Authorization', `Bearer ${orgAOwnerToken}`)
      .expect(200);

    const bi = biRes.body.data;
    expect(bi.forecasts.length).toBeGreaterThanOrEqual(1);
    const fastForecast = bi.forecasts.find((f: { tenantMedicineId: string }) => f.tenantMedicineId === fastMedId);
    expect(fastForecast).toBeDefined();
    expect(fastForecast.requiresHumanApproval).toBe(true);
    expect(fastForecast.confidenceIntervalLow).toBeLessThanOrEqual(fastForecast.predictedDemandUnits);
    expect(fastForecast.confidenceIntervalHigh).toBeGreaterThanOrEqual(fastForecast.predictedDemandUnits);
    expect(fastForecast.assumptions).toContain('Moving average');

    // Dead stock includes deadMed (0 sales) and excludes fastMed
    expect(bi.deadStock.some((d: { tenantMedicineId: string }) => d.tenantMedicineId === deadMedId)).toBe(true);
    expect(bi.deadStock.some((d: { tenantMedicineId: string }) => d.tenantMedicineId === fastMedId)).toBe(false);

    // Profitability includes fastMed
    const prof = bi.topProfitableProducts.find((p: { tenantMedicineId: string }) => p.tenantMedicineId === fastMedId);
    expect(prof).toBeDefined();
    expect(prof.unitsSold).toBe(12);
    expect(prof.grossProfit).toBeGreaterThan(0);
  });
});
