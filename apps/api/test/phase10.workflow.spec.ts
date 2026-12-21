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

describe('Phase 10 End-to-End Pharmacy Workflow: PO -> GRN -> Inventory -> POS -> Return -> Accounting -> Dashboard', () => {
  let app: INestApplication;
  let ownerToken: string;
  let branchId: string;
  let supplierId: string;
  let medicineId: string;
  let poId: string;
  let invoiceId: string;
  let invoiceItemId: string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();

    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/app/auth/login')
      .send({ email: 'owner@arogyaseva.local', password: process.env.SEED_PHARMACY_PASSWORD || 'MedRishi@Pharmacy2026!' })
      .expect(200);

    ownerToken = loginRes.body.data.accessToken;
    branchId = loginRes.body.data.profile.branches[0].id;
  });

  afterAll(async () => {
    await app.close();
  });

  it('connects PO -> GRN (closing PO) -> Inventory -> POS -> Sales Return -> Balanced P&L/BS -> Live Dashboard', async () => {
    const tag = Date.now().toString(36).toUpperCase();

    // 1. Create Supplier
    const supRes = await request(app.getHttpServer())
      .post('/api/v1/app/suppliers')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ name: `P10 Distributor ${tag}`, stateCode: '27', paymentTermsDays: 30 })
      .expect(201);
    supplierId = supRes.body.data.id;

    // 2. Create Medicine
    const medRes = await request(app.getHttpServer())
      .post('/api/v1/app/medicines')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Branch-Id', branchId)
      .send({
        localSku: `P10-${tag}`,
        brandName: `Phase10Med ${tag}`,
        genericComposition: 'Paracetamol 500mg',
        dosageForm: 'TABLET',
        packLabel: '10 Tabs',
        unitsPerPack: 10,
        hsnCode: '3004',
        gstRate: 12,
        scheduleClass: 'OTC',
        minStockLevel: 5,
      })
      .expect(201);
    medicineId = medRes.body.data.id;

    // 3. Create Purchase Order (OPEN)
    const poRes = await request(app.getHttpServer())
      .post('/api/v1/app/purchases/orders')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Branch-Id', branchId)
      .send({
        supplierId,
        items: [{ tenantMedicineId: medicineId, orderedQtyUnits: 20, expectedUnitRate: 10 }],
      })
      .expect(201);
    poId = poRes.body.data.id;
    expect(poRes.body.data.status).toBe('OPEN');

    // 4. Receive GRN linked to PO (closes PO, creates batch, posts journal)
    const grnRes = await request(app.getHttpServer())
      .post('/api/v1/app/purchases/grns')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Branch-Id', branchId)
      .set('Idempotency-Key', generateUuidV7())
      .send({
        supplierId,
        purchaseOrderId: poId,
        supplierInvoiceNo: `INV-${tag}`,
        supplierInvoiceDate: new Date().toISOString().slice(0, 10),
        items: [
          {
            tenantMedicineId: medicineId,
            batchNumber: `B-${tag}`,
            expiryDate: '2028-12-31',
            billedQtyUnits: 20,
            freeQtyUnits: 2,
            purchaseRatePerUnit: 10,
            mrpPerUnit: 15,
            gstRate: 12,
          },
        ],
      })
      .expect(201);
    expect(grnRes.body.data.grnNumber).toBeTruthy();

    // Verify PO moved to RECEIVED
    const ordersRes = await request(app.getHttpServer())
      .get('/api/v1/app/purchases/orders')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Branch-Id', branchId)
      .expect(200);
    const closedPo = ordersRes.body.data.find((o: { id: string }) => o.id === poId);
    expect(closedPo.status).toBe('RECEIVED');

    // 5. Verify Inventory Batch has 22 units (20 billed + 2 free)
    const batchesRes = await request(app.getHttpServer())
      .get('/api/v1/app/inventory/batches')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Branch-Id', branchId)
      .expect(200);
    const batch = batchesRes.body.data.find((b: { batchNumber: string }) => b.batchNumber === `B-${tag}`);
    expect(batch).toBeDefined();
    expect(batch.currentQtyUnits).toBe(22);

    // 6. POS Billing (sell 5 units -> batch should drop to 17)
    const invRes = await request(app.getHttpServer())
      .post('/api/v1/app/pos/invoices')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Branch-Id', branchId)
      .set('Idempotency-Key', generateUuidV7())
      .send({
        clientTxnUuid: generateUuidV7(),
        terminalCode: 'WEB01',
        items: [{ tenantMedicineId: medicineId, quantityUnits: 5, unitSellingPrice: 15, discountPct: 0 }],
        payments: [{ method: 'CASH', amount: 75 }],
      })
      .expect(201);
    invoiceId = invRes.body.data.id;
    invoiceItemId = invRes.body.data.items[0].id;
    expect(Number(invRes.body.data.grandTotal)).toBe(75);

    // 7. Sales Return (return 2 units RESTOCKABLE -> batch should become 19)
    await request(app.getHttpServer())
      .post('/api/v1/app/pos/returns')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Branch-Id', branchId)
      .send({
        salesInvoiceId: invoiceId,
        reason: 'Customer return sealed strip',
        items: [{ salesInvoiceItemId: invoiceItemId, returnQtyUnits: 2, disposition: 'RESTOCKABLE' }],
      })
      .expect(201);

    const batchesAfter = await request(app.getHttpServer())
      .get('/api/v1/app/inventory/batches')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Branch-Id', branchId)
      .expect(200);
    const batchAfter = batchesAfter.body.data.find((b: { batchNumber: string }) => b.batchNumber === `B-${tag}`);
    expect(batchAfter.currentQtyUnits).toBe(19);

    // 7b. Purchase Return (Gap A): return 3 units to supplier -> batch becomes 16, debit note generated
    const prRes = await request(app.getHttpServer())
      .post('/api/v1/app/purchases/returns')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Branch-Id', branchId)
      .send({
        supplierId,
        grnId: grnRes.body.data.id,
        reason: 'Excess stock return to distributor',
        items: [
          {
            tenantMedicineId: medicineId,
            batchNumber: `B-${tag}`,
            returnQtyUnits: 3,
            reasonCode: 'EXCESS_STOCK',
          },
        ],
      })
      .expect(201);
    expect(prRes.body.data.debitNoteNo).toBeTruthy();

    // 7c. Sales Return QUARANTINED (Gap C): 1 unit quarantined -> sellable qty MUST STAY 16 & batch quarantined
    await request(app.getHttpServer())
      .post('/api/v1/app/pos/returns')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Branch-Id', branchId)
      .send({
        salesInvoiceId: invoiceId,
        reason: 'Opened pack damaged seal',
        items: [{ salesInvoiceItemId: invoiceItemId, returnQtyUnits: 1, disposition: 'QUARANTINED' }],
      })
      .expect(201);

    const batchesAfterQuar = await request(app.getHttpServer())
      .get('/api/v1/app/inventory/batches')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Branch-Id', branchId)
      .expect(200);
    const batchQuar = batchesAfterQuar.body.data.find((b: { batchNumber: string }) => b.batchNumber === `B-${tag}`);
    expect(batchQuar.currentQtyUnits).toBe(16);
    expect(batchQuar.isQuarantined).toBe(true);

    // 8. Accounting Reconciliation: Trial Balance, Financial Statements & Journals
    const tbRes = await request(app.getHttpServer())
      .get('/api/v1/app/accounting/trial-balance')
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    expect(Math.abs(tbRes.body.data.totals.debit - tbRes.body.data.totals.credit)).toBeLessThan(0.05);

    const fsRes = await request(app.getHttpServer())
      .get('/api/v1/app/accounting/financial-statements')
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    expect(fsRes.body.data.balanceSheet.balanced).toBe(true);
    expect(fsRes.body.data.profitAndLoss.totalRevenue).toBeGreaterThan(0);

    // 9. Live Operational Dashboard reflects transactions & fast-moving medicines
    const dashRes = await request(app.getHttpServer())
      .get('/api/v1/app/dashboard')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Branch-Id', branchId)
      .expect(200);
    expect(dashRes.body.data.kpis.todayTransactionCount).toBeGreaterThanOrEqual(1);
    expect(dashRes.body.data.kpis.monthlyPurchasesTotal).toBeGreaterThan(0);
    expect(dashRes.body.data.pendingApprovals).toBeDefined();
    expect(Array.isArray(dashRes.body.data.fastMovingMedicines)).toBe(true);
  });
});
