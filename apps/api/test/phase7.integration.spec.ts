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

describe('Phase 7 Universal Windows Migration Agent, Idempotent Staging, Reconciliation & Rollback', () => {
  let app: INestApplication;
  const suffix = Date.now().toString(36);

  let platformToken = '';
  let orgAOwnerToken = '';
  let orgBOwnerToken = '';
  let orgABranchId = '';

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

    const createOrgA = await request(app.getHttpServer())
      .post('/api/v1/platform/organizations')
      .set('Authorization', `Bearer ${platformToken}`)
      .send({
        name: `Phase7 OrgA ${suffix}`,
        legalEntityName: `Phase7 Pharmacy A Pvt Ltd ${suffix}`,
        slug: `p7-orga-${suffix}`,
        planCode: 'GROWTH',
        initialBranch: {
          code: 'P7A1',
          name: 'Phase7 Main A',
          stateCode: '27',
          city: 'Pune',
          addressLine1: '50 FC Road',
          pincode: '411004',
        },
        ownerUser: {
          fullName: 'Phase7 Owner A',
          email: `p7.owner.a.${suffix}@test.local`,
          password: 'Password@123',
        },
      })
      .expect(201);
    orgABranchId = createOrgA.body.data.branches[0].id;

    const loginA = await request(app.getHttpServer())
      .post('/api/v1/app/auth/login')
      .send({
        email: `p7.owner.a.${suffix}@test.local`,
        password: 'Password@123',
      })
      .expect(200);
    orgAOwnerToken = loginA.body.data.accessToken;

    await request(app.getHttpServer())
      .post('/api/v1/platform/organizations')
      .set('Authorization', `Bearer ${platformToken}`)
      .send({
        name: `Phase7 OrgB ${suffix}`,
        legalEntityName: `Phase7 Pharmacy B Pvt Ltd ${suffix}`,
        slug: `p7-orgb-${suffix}`,
        planCode: 'GROWTH',
        initialBranch: {
          code: 'P7B1',
          name: 'Phase7 Main B',
          stateCode: '27',
          city: 'Mumbai',
          addressLine1: '60 Dadar',
          pincode: '400014',
        },
        ownerUser: {
          fullName: 'Phase7 Owner B',
          email: `p7.owner.b.${suffix}@test.local`,
          password: 'Password@123',
        },
      })
      .expect(201);

    const loginB = await request(app.getHttpServer())
      .post('/api/v1/app/auth/login')
      .send({
        email: `p7.owner.b.${suffix}@test.local`,
        password: 'Password@123',
      })
      .expect(200);
    orgBOwnerToken = loginB.body.data.accessToken;
  });

  afterAll(async () => {
    await app.close();
  });

  it('pairs agent, stages idempotent resumable chunks, reconciles, commits, enforces tenant isolation, and rolls back cleanly', async () => {
    // 1. Admin creates one-time pairing token
    const pairCodeRes = await request(app.getHttpServer())
      .post(`/api/v1/app/branches/${orgABranchId}/migrations/pairing-token`)
      .set('Authorization', `Bearer ${orgAOwnerToken}`)
      .send({ sourceSoftware: 'MARG_ERP', extractionMethod: 'DIRECT_DB_READONLY' })
      .expect(201);

    const { sessionId, pairingCode } = pairCodeRes.body.data;
    expect(pairingCode).toMatch(/^MR-/);

    // 2. Desktop worker pairs using one-time pairing code
    const agentPairRes = await request(app.getHttpServer())
      .post('/api/v1/migration-agent/pair')
      .send({ pairingCode, agentHostname: 'COUNTER-PC-01' })
      .expect(201);
    const agentToken = agentPairRes.body.data.agentSessionToken;
    expect(agentToken).toBeTruthy();

    // Replay pairing code must fail
    await request(app.getHttpServer())
      .post('/api/v1/migration-agent/pair')
      .send({ pairingCode, agentHostname: 'ROGUE-PC' })
      .expect(409);

    // 3. Idempotent chunked upload (simulate interrupted retry with same idempotencyKey)
    const medIdemKey = generateUuidV7();
    const medRows = [
      {
        localSku: `MARG-MED-${suffix}`,
        brandName: `Marg Dolo 650 ${suffix}`,
        genericComposition: 'Paracetamol 650mg',
        hsnCode: '3004',
        gstRate: 12,
        scheduleClass: 'OTC',
      },
    ];

    const c1 = await request(app.getHttpServer())
      .post(`/api/v1/migration-agent/sessions/${sessionId}/chunks`)
      .set('Authorization', `Bearer ${agentToken}`)
      .send({ chunkSeq: 1, entityType: 'MEDICINES', idempotencyKey: medIdemKey, rows: medRows })
      .expect(201);
    expect(c1.body.data.deduplicated).toBe(false);

    const c1Retry = await request(app.getHttpServer())
      .post(`/api/v1/migration-agent/sessions/${sessionId}/chunks`)
      .set('Authorization', `Bearer ${agentToken}`)
      .send({ chunkSeq: 1, entityType: 'MEDICINES', idempotencyKey: medIdemKey, rows: medRows })
      .expect(201);
    expect(c1Retry.body.data.deduplicated).toBe(true);

    // Stage Batches, Suppliers, Customers
    await request(app.getHttpServer())
      .post(`/api/v1/migration-agent/sessions/${sessionId}/chunks`)
      .set('Authorization', `Bearer ${agentToken}`)
      .send({
        chunkSeq: 2,
        entityType: 'BATCHES',
        idempotencyKey: generateUuidV7(),
        rows: [
          {
            localSku: `MARG-MED-${suffix}`,
            batchNumber: 'MRG-B01',
            expiryDate: '2028-05-31',
            qtyUnits: 25,
            purchaseRate: 18,
            mrp: 30,
          },
        ],
      })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/migration-agent/sessions/${sessionId}/chunks`)
      .set('Authorization', `Bearer ${agentToken}`)
      .send({
        chunkSeq: 3,
        entityType: 'SUPPLIERS',
        idempotencyKey: generateUuidV7(),
        rows: [{ name: `Marg Dist ${suffix}`, stateCode: '27', outstandingBalance: 1500 }],
      })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/migration-agent/sessions/${sessionId}/chunks`)
      .set('Authorization', `Bearer ${agentToken}`)
      .send({
        chunkSeq: 4,
        entityType: 'CUSTOMERS',
        idempotencyKey: generateUuidV7(),
        rows: [{ fullName: 'Migrated Patient', phone: '9811122233' }],
      })
      .expect(201);

    // Finalize preview
    await request(app.getHttpServer())
      .post(`/api/v1/migration-agent/sessions/${sessionId}/preview`)
      .set('Authorization', `Bearer ${agentToken}`)
      .send({
        sourceCounts: { medicines: 1, batches: 1, suppliers: 1, customers: 1 },
        domains: [
          { domain: 'Medicine Master', classification: 'FULLY_RECOVERED' },
          { domain: 'Opening Batch Stock', classification: 'FULLY_RECOVERED' },
          { domain: 'Suppliers', classification: 'FULLY_RECOVERED' },
          { domain: 'Customers', classification: 'PARTIALLY_RECOVERED', notes: 'DPDP consent defaulted to transactional' },
        ],
      })
      .expect(201);

    // 4. Cross-tenant isolation: Org B cannot see Org A's migration sessions
    const orgBSessions = await request(app.getHttpServer())
      .get(`/api/v1/app/branches/${orgABranchId}/migrations`)
      .set('Authorization', `Bearer ${orgBOwnerToken}`)
      .expect(403);
    expect(orgBSessions.body.error).toBeTruthy();

    // 5. Human-approved Commit
    const commitRes = await request(app.getHttpServer())
      .post(`/api/v1/app/branches/${orgABranchId}/migrations/${sessionId}/commit`)
      .set('Authorization', `Bearer ${orgAOwnerToken}`)
      .expect(201);

    expect(commitRes.body.data.status).toBe('COMMITTED');
    expect(commitRes.body.data.totals.importedMedicines).toBe(1);
    expect(commitRes.body.data.totals.importedBatches).toBe(1);
    expect(commitRes.body.data.totals.importedSuppliers).toBe(1);
    expect(commitRes.body.data.totals.importedCustomers).toBe(1);

    // Verify batch stock is live in Inventory
    const batchesRes = await request(app.getHttpServer())
      .get('/api/v1/app/inventory/batches')
      .set('Authorization', `Bearer ${orgAOwnerToken}`)
      .set('X-Branch-Id', orgABranchId)
      .expect(200);
    const importedBatch = batchesRes.body.data.find((b: { batchNumber: string }) => b.batchNumber === 'MRG-B01');
    expect(importedBatch).toBeDefined();
    expect(importedBatch.currentQtyUnits).toBe(25);

    // 6. One-Click Rollback
    const rollbackRes = await request(app.getHttpServer())
      .post(`/api/v1/app/branches/${orgABranchId}/migrations/${sessionId}/rollback`)
      .set('Authorization', `Bearer ${orgAOwnerToken}`)
      .expect(201);

    expect(rollbackRes.body.data.status).toBe('ROLLED_BACK');
    expect(rollbackRes.body.data.totals.importedBatches).toBe(0);

    const batchesAfter = await request(app.getHttpServer())
      .get('/api/v1/app/inventory/batches')
      .set('Authorization', `Bearer ${orgAOwnerToken}`)
      .set('X-Branch-Id', orgABranchId)
      .expect(200);
    const rolledBatch = batchesAfter.body.data.find((b: { batchNumber: string }) => b.batchNumber === 'MRG-B01');
    expect(rolledBatch.currentQtyUnits).toBe(0);
    expect(rolledBatch.isQuarantined).toBe(true);
  });
});
