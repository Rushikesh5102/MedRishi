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
import { PrismaService } from '../dist/modules/prisma/prisma.module.js';

describe('Phase 3 Core Pharmacy Ops, FEFO, Concurrency, Offline Sync & Compliance', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  const suffix = Date.now().toString(36);
  let platformToken = '';
  let orgAToken = '';
  let orgABranch1Id = '';
  let orgABranch2Id = '';
  let orgBToken = '';

  let supplierId = '';
  let medOtcId = '';
  let medSchH1Id = '';
  let medSchXId = '';
  let customerId = '';
  let createdInvoiceId = '';
  let createdInvoiceItemId = '';

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);

    const pLogin = await request(app.getHttpServer())
      .post('/api/v1/platform/auth/login')
      .send({
        email: process.env.SEED_PLATFORM_ADMIN_EMAIL ?? 'platform-admin@medrishi.local',
        password: process.env.SEED_PLATFORM_ADMIN_PASSWORD ?? 'MedRishi@Platform2026!',
      })
      .expect(200);
    platformToken = pLogin.body.data.accessToken;

    const createOrgA = await request(app.getHttpServer())
      .post('/api/v1/platform/organizations')
      .set('Authorization', `Bearer ${platformToken}`)
      .send({
        name: `Phase3 OrgA ${suffix}`,
        legalEntityName: `Phase3 OrgA Pvt Ltd ${suffix}`,
        slug: `p3-orga-${suffix}`,
        planCode: 'CHAIN',
        initialBranch: {
          code: 'P3A1',
          name: 'OrgA Main',
          gstin: '27AAACA1234B1Z5',
          stateCode: '27',
          city: 'Pune',
          addressLine1: '10 MG Road',
          pincode: '411001',
        },
        ownerUser: {
          fullName: 'OrgA Owner',
          email: `p3.orga.${suffix}@test.local`,
          password: 'OrgAOwner@2026',
        },
      })
      .expect(201);
    orgABranch1Id = createOrgA.body.data.branches[0].id;

    const createOrgB = await request(app.getHttpServer())
      .post('/api/v1/platform/organizations')
      .set('Authorization', `Bearer ${platformToken}`)
      .send({
        name: `Phase3 OrgB ${suffix}`,
        legalEntityName: `Phase3 OrgB Pvt Ltd ${suffix}`,
        slug: `p3-orgb-${suffix}`,
        planCode: 'STARTER',
        initialBranch: {
          code: 'P3B1',
          name: 'OrgB Main',
          stateCode: '29',
          city: 'Bengaluru',
          addressLine1: '20 Residency Rd',
          pincode: '560025',
        },
        ownerUser: {
          fullName: 'OrgB Owner',
          email: `p3.orgb.${suffix}@test.local`,
          password: 'OrgBOwner@2026',
        },
      })
      .expect(201);
    expect(createOrgB.body.data.id).toBeTruthy();

    const loginA = await request(app.getHttpServer())
      .post('/api/v1/app/auth/login')
      .send({ email: `p3.orga.${suffix}@test.local`, password: 'OrgAOwner@2026' })
      .expect(200);
    orgAToken = loginA.body.data.accessToken;

    const loginB = await request(app.getHttpServer())
      .post('/api/v1/app/auth/login')
      .send({ email: `p3.orgb.${suffix}@test.local`, password: 'OrgBOwner@2026' })
      .expect(200);
    orgBToken = loginB.body.data.accessToken;

    const b2Res = await request(app.getHttpServer())
      .post('/api/v1/app/branches')
      .set('Authorization', `Bearer ${orgAToken}`)
      .send({
        code: 'P3A2',
        name: 'OrgA Second Branch',
        stateCode: '27',
        city: 'Mumbai',
        addressLine1: '22 Dadar West',
        pincode: '400028',
      })
      .expect(201);
    orgABranch2Id = b2Res.body.data.id;
  });

  afterAll(async () => {
    await app.close();
  });

  it('creates suppliers, medicines, customers (DPDP), and posts idempotent GRN with Free Qty', async () => {
    const supRes = await request(app.getHttpServer())
      .post('/api/v1/app/suppliers')
      .set('Authorization', `Bearer ${orgAToken}`)
      .send({ name: `MedDistributors ${suffix}`, stateCode: '27' })
      .expect(201);
    supplierId = supRes.body.data.id;

    const med1 = await request(app.getHttpServer())
      .post('/api/v1/app/medicines')
      .set('Authorization', `Bearer ${orgAToken}`)
      .send({
        localSku: `PARA650-${suffix}`,
        barcode: `890123${suffix.slice(-4)}`,
        brandName: 'Dolo 650',
        genericComposition: 'Paracetamol 650mg',
        hsnCode: '3004',
        gstRate: 12,
        scheduleClass: 'OTC',
      })
      .expect(201);
    medOtcId = med1.body.data.id;

    const med2 = await request(app.getHttpServer())
      .post('/api/v1/app/medicines')
      .set('Authorization', `Bearer ${orgAToken}`)
      .send({
        localSku: `AZI500-${suffix}`,
        brandName: 'Azithral 500',
        genericComposition: 'Azithromycin 500mg',
        hsnCode: '3004',
        gstRate: 12,
        scheduleClass: 'H1',
      })
      .expect(201);
    medSchH1Id = med2.body.data.id;

    const med3 = await request(app.getHttpServer())
      .post('/api/v1/app/medicines')
      .set('Authorization', `Bearer ${orgAToken}`)
      .send({
        localSku: `ALPRA-${suffix}`,
        brandName: 'Alprax 0.5',
        genericComposition: 'Alprazolam 0.5mg',
        hsnCode: '3004',
        gstRate: 12,
        scheduleClass: 'X',
      })
      .expect(201);
    medSchXId = med3.body.data.id;

    const custRes = await request(app.getHttpServer())
      .post('/api/v1/app/customers')
      .set('Authorization', `Bearer ${orgAToken}`)
      .send({
        fullName: 'Ramesh Patil',
        phone: '9876543210',
        dpdpTransactionalConsent: true,
        dpdpMarketingConsent: false,
      })
      .expect(201);
    customerId = custRes.body.data.id;
    expect(custRes.body.data.phoneMasked).toBe('******3210');

    const grnKey = generateUuidV7();
    const grnPayload = {
      supplierId,
      supplierInvoiceNo: `INV-${suffix}`,
      supplierInvoiceDate: '2026-12-17',
      items: [
        {
          tenantMedicineId: medOtcId,
          batchNumber: 'BATCH-SOON',
          expiryDate: '2027-03-31',
          billedQtyUnits: 10,
          freeQtyUnits: 2,
          purchaseRatePerUnit: 120,
          mrpPerUnit: 150,
          gstRate: 12,
        },
        {
          tenantMedicineId: medOtcId,
          batchNumber: 'BATCH-LATER',
          expiryDate: '2028-12-31',
          billedQtyUnits: 20,
          freeQtyUnits: 0,
          purchaseRatePerUnit: 100,
          mrpPerUnit: 150,
          gstRate: 12,
        },
        {
          tenantMedicineId: medSchH1Id,
          batchNumber: 'H1-B1',
          expiryDate: '2028-06-30',
          billedQtyUnits: 10,
          freeQtyUnits: 0,
          purchaseRatePerUnit: 80,
          mrpPerUnit: 112,
          gstRate: 12,
        },
        {
          tenantMedicineId: medSchXId,
          batchNumber: 'X-B1',
          expiryDate: '2028-06-30',
          billedQtyUnits: 5,
          freeQtyUnits: 0,
          purchaseRatePerUnit: 50,
          mrpPerUnit: 75,
          gstRate: 12,
        },
      ],
    };

    const grn1 = await request(app.getHttpServer())
      .post('/api/v1/app/purchases/grns')
      .set('Authorization', `Bearer ${orgAToken}`)
      .set('X-Branch-Id', orgABranch1Id)
      .set('Idempotency-Key', grnKey)
      .send(grnPayload)
      .expect(201);

    // Replay same Idempotency-Key -> returns same GRN without duplicating stock
    const grnReplay = await request(app.getHttpServer())
      .post('/api/v1/app/purchases/grns')
      .set('Authorization', `Bearer ${orgAToken}`)
      .set('X-Branch-Id', orgABranch1Id)
      .set('Idempotency-Key', grnKey)
      .send(grnPayload)
      .expect(201);
    expect(grnReplay.body.data.id).toBe(grn1.body.data.id);

    const batchesRes = await request(app.getHttpServer())
      .get('/api/v1/app/inventory/batches')
      .set('Authorization', `Bearer ${orgAToken}`)
      .set('X-Branch-Id', orgABranch1Id)
      .expect(200);
    const soonBatch = batchesRes.body.data.find((b: { batchNumber: string }) => b.batchNumber === 'BATCH-SOON');
    expect(soonBatch.currentQtyUnits).toBe(12); // 10 billed + 2 free, NOT 24!
    expect(soonBatch.purchaseRate).toBe(100); // (10*120)/(10+2) = 100
  });

  it('enforces FEFO deduction, MRP cap, Schedule H1/X licences & statutory registers', async () => {
    // 1. MRP cap rejection
    await request(app.getHttpServer())
      .post('/api/v1/app/pos/invoices')
      .set('Authorization', `Bearer ${orgAToken}`)
      .set('X-Branch-Id', orgABranch1Id)
      .send({
        clientTxnUuid: generateUuidV7(),
        items: [{ tenantMedicineId: medOtcId, quantityUnits: 1, unitSellingPrice: 200 }],
        payments: [{ method: 'CASH', amount: 200 }],
      })
      .expect(400);

    // 2. Schedule X blocked without Form 20F license
    const noLicRes = await request(app.getHttpServer())
      .post('/api/v1/app/pos/invoices')
      .set('Authorization', `Bearer ${orgAToken}`)
      .set('X-Branch-Id', orgABranch1Id)
      .send({
        clientTxnUuid: generateUuidV7(),
        patientName: 'Test Patient',
        prescriberName: 'Dr. Rao',
        items: [{ tenantMedicineId: medSchXId, quantityUnits: 1 }],
        payments: [{ method: 'CASH', amount: 75 }],
      })
      .expect(403);
    expect(noLicRes.body.error.code).toBe('SCHEDULE_X_LICENSE_REQUIRED');

    // Add Form 20F license to Branch 1
    await request(app.getHttpServer())
      .post(`/api/v1/app/branches/${orgABranch1Id}/licenses`)
      .set('Authorization', `Bearer ${orgAToken}`)
      .send({
        formType: 'FORM_20F',
        licenseNumber: `MH-20F-${suffix}`,
        validFrom: '2025-01-01',
        validUntil: '2030-12-31',
      })
      .expect(201);

    // 3. Schedule H1/X blocked without patient/prescriber details
    await request(app.getHttpServer())
      .post('/api/v1/app/pos/invoices')
      .set('Authorization', `Bearer ${orgAToken}`)
      .set('X-Branch-Id', orgABranch1Id)
      .send({
        clientTxnUuid: generateUuidV7(),
        items: [{ tenantMedicineId: medSchH1Id, quantityUnits: 1 }],
        payments: [{ method: 'CASH', amount: 112 }],
      })
      .expect(400);

    // 4. Valid FEFO split sale (13 units of OTC -> 12 from BATCH-SOON + 1 from BATCH-LATER) + H1 + X
    const saleRes = await request(app.getHttpServer())
      .post('/api/v1/app/pos/invoices')
      .set('Authorization', `Bearer ${orgAToken}`)
      .set('X-Branch-Id', orgABranch1Id)
      .send({
        clientTxnUuid: generateUuidV7(),
        customerId,
        patientName: 'Ramesh Patil',
        patientAddress: 'Pune',
        prescriberName: 'Dr. Deshpande',
        prescriberAddress: 'FC Road Pune',
        items: [
          { tenantMedicineId: medOtcId, quantityUnits: 13 },
          { tenantMedicineId: medSchH1Id, quantityUnits: 2 },
          { tenantMedicineId: medSchXId, quantityUnits: 1 },
        ],
        payments: [
          { method: 'CASH', amount: 1000 },
          { method: 'UPI', amount: 1249 },
        ],
      })
      .expect(201);

    createdInvoiceId = saleRes.body.data.id;
    createdInvoiceItemId = saleRes.body.data.items[0].id;
    expect(saleRes.body.data.items.filter((i: { batchNumber: string }) => i.batchNumber === 'BATCH-SOON')[0].quantityUnits).toBe(12);
    expect(saleRes.body.data.items.filter((i: { batchNumber: string }) => i.batchNumber === 'BATCH-LATER')[0].quantityUnits).toBe(1);

    // Verify Statutory Registers populated
    const h1Regs = await request(app.getHttpServer())
      .get('/api/v1/app/compliance/registers?type=SCHEDULE_H1')
      .set('Authorization', `Bearer ${orgAToken}`)
      .set('X-Branch-Id', orgABranch1Id)
      .expect(200);
    expect(h1Regs.body.data).toHaveLength(1);

    const xRegs = await request(app.getHttpServer())
      .get('/api/v1/app/compliance/registers?type=SCHEDULE_X')
      .set('Authorization', `Bearer ${orgAToken}`)
      .set('X-Branch-Id', orgABranch1Id)
      .expect(200);
    expect(xRegs.body.data).toHaveLength(1);
  });

  it('prevents concurrent oversell when two cashiers sell the last unit simultaneously', async () => {
    const raceMed = await request(app.getHttpServer())
      .post('/api/v1/app/medicines')
      .set('Authorization', `Bearer ${orgAToken}`)
      .send({
        localSku: `RACE-${suffix}`,
        brandName: 'Race Drug',
        genericComposition: 'Test Salt 10mg',
        hsnCode: '3004',
        gstRate: 12,
        scheduleClass: 'OTC',
      })
      .expect(201);

    await request(app.getHttpServer())
      .post('/api/v1/app/purchases/grns')
      .set('Authorization', `Bearer ${orgAToken}`)
      .set('X-Branch-Id', orgABranch1Id)
      .send({
        supplierId,
        supplierInvoiceNo: `RACE-INV-${suffix}`,
        supplierInvoiceDate: '2026-12-17',
        items: [
          {
            tenantMedicineId: raceMed.body.data.id,
            batchNumber: 'RACE-B1',
            expiryDate: '2028-01-01',
            billedQtyUnits: 1,
            freeQtyUnits: 0,
            purchaseRatePerUnit: 50,
            mrpPerUnit: 100,
            gstRate: 12,
          },
        ],
      })
      .expect(201);

    const [r1, r2] = await Promise.all([
      request(app.getHttpServer())
        .post('/api/v1/app/pos/invoices')
        .set('Authorization', `Bearer ${orgAToken}`)
        .set('X-Branch-Id', orgABranch1Id)
        .send({
          clientTxnUuid: generateUuidV7(),
          items: [{ tenantMedicineId: raceMed.body.data.id, quantityUnits: 1 }],
          payments: [{ method: 'CASH', amount: 100 }],
        }),
      request(app.getHttpServer())
        .post('/api/v1/app/pos/invoices')
        .set('Authorization', `Bearer ${orgAToken}`)
        .set('X-Branch-Id', orgABranch1Id)
        .send({
          clientTxnUuid: generateUuidV7(),
          items: [{ tenantMedicineId: raceMed.body.data.id, quantityUnits: 1 }],
          payments: [{ method: 'CASH', amount: 100 }],
        }),
    ]);

    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual([201, 409]);

    const batches = await request(app.getHttpServer())
      .get('/api/v1/app/inventory/batches')
      .set('Authorization', `Bearer ${orgAToken}`)
      .set('X-Branch-Id', orgABranch1Id)
      .expect(200);
    const raceBatch = batches.body.data.find((b: { batchNumber: string }) => b.batchNumber === 'RACE-B1');
    expect(raceBatch.currentQtyUnits).toBe(0);
  });

  it('handles idempotent offline POS sync and concurrent offline oversell reconciliation', async () => {
    const offlineUuid = generateUuidV7();
    const syncPayload = {
      terminalCode: 'T01',
      transactions: [
        {
          clientTxnUuid: offlineUuid,
          invoiceNumber: `P3A1-OFF-${suffix}`,
          billedAt: '2026-12-17T08:30:00.000Z',
          items: [{ tenantMedicineId: medOtcId, quantityUnits: 2 }],
          payments: [{ method: 'CASH', amount: 300 }],
        },
      ],
    };

    const sync1 = await request(app.getHttpServer())
      .post('/api/v1/app/pos/sync')
      .set('Authorization', `Bearer ${orgAToken}`)
      .set('X-Branch-Id', orgABranch1Id)
      .send(syncPayload)
      .expect(201);
    expect(sync1.body.data.results[0].syncStatus).toBe('OFFLINE_SYNCED');

    // Replay same offline sync batch -> idempotent, zero duplicate invoice
    const syncReplay = await request(app.getHttpServer())
      .post('/api/v1/app/pos/sync')
      .set('Authorization', `Bearer ${orgAToken}`)
      .set('X-Branch-Id', orgABranch1Id)
      .send(syncPayload)
      .expect(201);
    expect(syncReplay.body.data.results[0].invoiceNumber).toBe(sync1.body.data.results[0].invoiceNumber);

    // Offline oversell on depleted stock (medSchXId only had 5 total, sell remaining 4 first then sync 2 offline)
    await request(app.getHttpServer())
      .post('/api/v1/app/pos/invoices')
      .set('Authorization', `Bearer ${orgAToken}`)
      .set('X-Branch-Id', orgABranch1Id)
      .send({
        clientTxnUuid: generateUuidV7(),
        patientName: 'Online Patient',
        prescriberName: 'Dr. Mehta',
        items: [{ tenantMedicineId: medSchXId, quantityUnits: 4 }],
        payments: [{ method: 'CASH', amount: 300 }],
      })
      .expect(201);

    const oversellSync = await request(app.getHttpServer())
      .post('/api/v1/app/pos/sync')
      .set('Authorization', `Bearer ${orgAToken}`)
      .set('X-Branch-Id', orgABranch1Id)
      .send({
        terminalCode: 'T02',
        transactions: [
          {
            clientTxnUuid: generateUuidV7(),
            invoiceNumber: `P3A1-OVR-${suffix}`,
            patientName: 'Offline Patient',
            prescriberName: 'Dr. Sen',
            items: [{ tenantMedicineId: medSchXId, quantityUnits: 2 }],
            payments: [{ method: 'CASH', amount: 150 }],
          },
        ],
      })
      .expect(201);
    expect(oversellSync.body.data.results[0].syncStatus).toBe('RECONCILE_REQUIRED');
  });

  it('processes sales return, inter-branch transfer, balanced trial balance, immutability & tenant isolation', async () => {
    // Sales Return
    const retRes = await request(app.getHttpServer())
      .post('/api/v1/app/pos/returns')
      .set('Authorization', `Bearer ${orgAToken}`)
      .set('X-Branch-Id', orgABranch1Id)
      .send({
        salesInvoiceId: createdInvoiceId,
        reason: 'Customer returned unopened strip',
        items: [{ salesInvoiceItemId: createdInvoiceItemId, returnQtyUnits: 1 }],
      })
      .expect(201);
    expect(retRes.body.data.creditNote.creditNoteNumber).toMatch(/^CN-/);

    // Inter-branch transfer from Branch 1 -> Branch 2
    const batches = await request(app.getHttpServer())
      .get('/api/v1/app/inventory/batches')
      .set('Authorization', `Bearer ${orgAToken}`)
      .set('X-Branch-Id', orgABranch1Id)
      .expect(200);
    const laterBatch = batches.body.data.find((b: { batchNumber: string }) => b.batchNumber === 'BATCH-LATER');

    const trfRes = await request(app.getHttpServer())
      .post('/api/v1/app/inventory/transfers')
      .set('Authorization', `Bearer ${orgAToken}`)
      .set('X-Branch-Id', orgABranch1Id)
      .send({
        toBranchId: orgABranch2Id,
        items: [{ batchId: laterBatch.id, qtyUnits: 5 }],
      })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/app/inventory/transfers/${trfRes.body.data.id}/receive`)
      .set('Authorization', `Bearer ${orgAToken}`)
      .set('X-Branch-Id', orgABranch2Id)
      .expect(201);

    // Double-Entry Trial Balance must balance exactly (Debit == Credit)
    const tbRes = await request(app.getHttpServer())
      .get('/api/v1/app/accounting/trial-balance')
      .set('Authorization', `Bearer ${orgAToken}`)
      .expect(200);
    expect(tbRes.body.data.totals.debit).toBeGreaterThan(0);
    expect(Math.abs(tbRes.body.data.totals.debit - tbRes.body.data.totals.credit)).toBeLessThan(0.01);

    // Cross-tenant isolation: Org B cannot read Org A's invoice or medicines
    await request(app.getHttpServer())
      .get(`/api/v1/app/pos/invoices/${createdInvoiceId}`)
      .set('Authorization', `Bearer ${orgBToken}`)
      .expect(404);

    const orgBMeds = await request(app.getHttpServer())
      .get('/api/v1/app/medicines')
      .set('Authorization', `Bearer ${orgBToken}`)
      .expect(200);
    expect(orgBMeds.body.data).toHaveLength(0);

    // Immutability check on stock_movements & statutory_register_entries
    const fakeId = generateUuidV7();
    await expect(
      prisma.client.$executeRaw`DELETE FROM tenant.stock_movements WHERE id = ${fakeId}::uuid`,
    ).rejects.toThrow();
    await expect(
      prisma.client.$executeRaw`UPDATE tenant.statutory_register_entries SET qty_supplied = 999 WHERE id = ${fakeId}::uuid`,
    ).rejects.toThrow();
  });
});
