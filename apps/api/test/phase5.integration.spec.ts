import { config as loadDotenv } from 'dotenv';
import { resolve } from 'node:path';
loadDotenv({ path: resolve(__dirname, '../../../.env') });

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../dist/app.module.js';
import { configureApp } from '../dist/app.factory.js';

describe('Phase 5 Document Intelligence, Prescriptions, Email Forwarding, Gmail & WhatsApp', () => {
  let app: INestApplication;
  const suffix = Date.now().toString(36);

  let platformToken = '';
  let ownerToken = '';
  let cashierToken = '';
  let branchId = '';
  let supplierId = '';
  let medicineId = '';
  let customerId = '';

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

    const createOrg = await request(app.getHttpServer())
      .post('/api/v1/platform/organizations')
      .set('Authorization', `Bearer ${platformToken}`)
      .send({
        name: `Phase5 Org ${suffix}`,
        legalEntityName: `Phase5 Pharmacy Pvt Ltd ${suffix}`,
        slug: `p5-org-${suffix}`,
        planCode: 'GROWTH',
        initialBranch: {
          code: 'P5B1',
          name: 'Phase5 Main',
          stateCode: '27',
          city: 'Pune',
          addressLine1: '100 Karve Road',
          pincode: '411004',
        },
        ownerUser: {
          fullName: 'Phase5 Pharmacist Owner',
          email: `p5.owner.${suffix}@test.local`,
          password: 'Phase5Owner@2026',
        },
      })
      .expect(201);
    branchId = createOrg.body.data.branches[0].id;

    const oLogin = await request(app.getHttpServer())
      .post('/api/v1/app/auth/login')
      .send({ email: `p5.owner.${suffix}@test.local`, password: 'Phase5Owner@2026' })
      .expect(200);
    ownerToken = oLogin.body.data.accessToken;

    const rolesRes = await request(app.getHttpServer())
      .get('/api/v1/app/roles')
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    const cashierRole = rolesRes.body.data.roles.find((r: { code: string }) => r.code === 'CASHIER');

    await request(app.getHttpServer())
      .post('/api/v1/app/employees')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        fullName: 'Phase5 Cashier',
        email: `p5.cashier.${suffix}@test.local`,
        password: 'Cashier@2026',
        roleId: cashierRole.id,
        branchAccessScope: 'ASSIGNED_BRANCHES',
        branchIds: [branchId],
      })
      .expect(201);

    const cLogin = await request(app.getHttpServer())
      .post('/api/v1/app/auth/login')
      .send({ email: `p5.cashier.${suffix}@test.local`, password: 'Cashier@2026' })
      .expect(200);
    cashierToken = cLogin.body.data.accessToken;

    const supRes = await request(app.getHttpServer())
      .post('/api/v1/app/suppliers')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ name: `P5 Distributor ${suffix}`, stateCode: '27' })
      .expect(201);
    supplierId = supRes.body.data.id;

    const medRes = await request(app.getHttpServer())
      .post('/api/v1/app/medicines')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        localSku: `P5-MED-${suffix}`,
        brandName: `Amoxil-${suffix}`,
        genericComposition: 'Amoxicillin 500mg',
        hsnCode: '3004',
        gstRate: 12,
        scheduleClass: 'H1',
      })
      .expect(201);
    medicineId = medRes.body.data.id;

    const custRes = await request(app.getHttpServer())
      .post('/api/v1/app/customers')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        fullName: 'Sita Kulkarni',
        phone: '9822011223',
        allergies: ['Amoxicillin'],
        dpdpTransactionalConsent: true,
        dpdpMarketingConsent: true,
      })
      .expect(201);
    customerId = custRes.body.data.id;
  });

  afterAll(async () => {
    await app.close();
  });

  it('ingests CSV purchase invoice, blocks duplicates, and posts GRN only after human approval', async () => {
    const csvContent = [
      'medicine,batch,expiry,qty,free,rate,mrp,gst,total',
      `Amoxil-${suffix},P5-B10,2028-09-30,10,2,80,120,12,896`,
    ].join('\n');
    const b64 = Buffer.from(csvContent, 'utf8').toString('base64');

    const ingestRes = await request(app.getHttpServer())
      .post('/api/v1/app/documents/ingest')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Branch-Id', branchId)
      .send({
        documentType: 'PURCHASE_INVOICE',
        fileName: 'dist-inv-1.csv',
        mimeType: 'text/csv',
        contentBase64: b64,
      })
      .expect(201);

    const job = ingestRes.body.data;
    expect(job.status).toBe('NEEDS_REVIEW');
    expect(job.extractedJson.items[0].matchedTenantMedicineId).toBe(medicineId);

    // Duplicate invoice upload rejected
    await request(app.getHttpServer())
      .post('/api/v1/app/documents/ingest')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Branch-Id', branchId)
      .send({
        documentType: 'PURCHASE_INVOICE',
        fileName: 'dist-inv-1-copy.csv',
        mimeType: 'text/csv',
        contentBase64: b64,
      })
      .expect(409);

    // Binary image without OCR_SERVICE_URL honestly returns 503
    await request(app.getHttpServer())
      .post('/api/v1/app/documents/ingest')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Branch-Id', branchId)
      .send({
        documentType: 'PURCHASE_INVOICE',
        fileName: 'scan.png',
        mimeType: 'image/png',
        contentBase64: Buffer.from('fake-png-bytes').toString('base64'),
      })
      .expect(503);

    // Human approval creates GRN and updates inventory batch
    const approveRes = await request(app.getHttpServer())
      .post(`/api/v1/app/documents/jobs/${job.id}/approve-to-grn`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Branch-Id', branchId)
      .send({
        supplierId,
        supplierInvoiceNo: `DOC-INV-${suffix}`,
        supplierInvoiceDate: '2026-12-19',
        items: job.extractedJson.items,
      })
      .expect(201);
    expect(approveRes.body.data.job.status).toBe('APPROVED_TO_GRN');

    const batchesRes = await request(app.getHttpServer())
      .get('/api/v1/app/inventory/batches')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Branch-Id', branchId)
      .expect(200);
    const b = batchesRes.body.data.find((x: { batchNumber: string }) => x.batchNumber === 'P5-B10');
    expect(b.currentQtyUnits).toBe(12);
  });

  it('captures prescription with allergy/duplicate/illegible warnings and enforces Pharmacist verification', async () => {
    const rxRes = await request(app.getHttpServer())
      .post('/api/v1/app/prescriptions')
      .set('Authorization', `Bearer ${cashierToken}`)
      .set('X-Branch-Id', branchId)
      .send({
        customerId,
        patientName: 'Sita Kulkarni',
        prescriberName: 'Dr. Joshi',
        rxDate: '2026-12-19',
        items: [
          { rawText: `Amoxil-${suffix}`, tenantMedicineId: medicineId, activeIngredientHint: 'Amoxicillin' },
          { rawText: 'Amoxycillin 250mg', activeIngredientHint: 'Amoxycillin', isIllegible: true },
        ],
      })
      .expect(201);

    const warnings = rxRes.body.data.safetyWarningsJson as Array<{ code: string }>;
    expect(warnings.some((w) => w.code === 'PATIENT_ALLERGY_MATCH')).toBe(true);
    expect(warnings.some((w) => w.code === 'DUPLICATE_ACTIVE_INGREDIENT')).toBe(true);
    expect(warnings.some((w) => w.code === 'ILLEGIBLE_FIELD')).toBe(true);
    expect(warnings.some((w) => w.code === 'SCHEDULE_CONTROLLED')).toBe(true);

    // Cashier CANNOT verify prescriptions
    await request(app.getHttpServer())
      .patch(`/api/v1/app/prescriptions/${rxRes.body.data.id}/verify`)
      .set('Authorization', `Bearer ${cashierToken}`)
      .set('X-Branch-Id', branchId)
      .send({ decision: 'VERIFIED' })
      .expect(403);

    // Owner/Pharmacist CAN verify
    const verifyRes = await request(app.getHttpServer())
      .patch(`/api/v1/app/prescriptions/${rxRes.body.data.id}/verify`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Branch-Id', branchId)
      .send({ decision: 'VERIFIED', pharmacistNotes: 'Confirmed with Dr. Joshi' })
      .expect(200);
    expect(verifyRes.body.data.verificationStatus).toBe('VERIFIED');
  });

  it('enforces Stage 1 email forwarding allowlist, Stage 2 Gmail OAuth boundary & WhatsApp DPDP opt-out', async () => {
    const cfgRes = await request(app.getHttpServer())
      .get('/api/v1/app/integrations/email')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Branch-Id', branchId)
      .expect(200);
    const fwdAddress = cfgRes.body.data.forwardingAddress as string;
    expect(fwdAddress).toMatch(/^invoices\+[a-f0-9]+@ingest\.medrishi\.in$/);

    await request(app.getHttpServer())
      .patch('/api/v1/app/integrations/email/forwarding')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Branch-Id', branchId)
      .send({ allowedSenderDomains: ['trusted-pharma.in'] })
      .expect(200);

    const sampleCsvB64 = Buffer.from(
      `medicine,batch,expiry,qty,rate,mrp,gst\nAmoxil-${suffix},FWD-B1,2028-10-01,5,80,120,12`,
      'utf8',
    ).toString('base64');

    // Untrusted sender domain rejected
    await request(app.getHttpServer())
      .post('/api/v1/app/integrations/email/inbound')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Branch-Id', branchId)
      .send({
        recipientAddress: fwdAddress,
        senderEmail: 'spam@unknown.com',
        subject: 'Invoice',
        attachmentFilename: 'fwd.csv',
        attachmentMimeType: 'text/csv',
        attachmentBase64: sampleCsvB64,
      })
      .expect(403);

    // Trusted sender domain creates NEEDS_REVIEW job
    const inboundOk = await request(app.getHttpServer())
      .post('/api/v1/app/integrations/email/inbound')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Branch-Id', branchId)
      .send({
        recipientAddress: fwdAddress,
        senderEmail: 'billing@trusted-pharma.in',
        subject: 'Distributor Invoice',
        attachmentFilename: 'fwd.csv',
        attachmentMimeType: 'text/csv',
        attachmentBase64: sampleCsvB64,
      })
      .expect(201);
    expect(inboundOk.body.data.sourceChannel).toBe('EMAIL_FORWARD');
    expect(inboundOk.body.data.status).toBe('NEEDS_REVIEW');

    // Gmail OAuth honestly returns 503 when not configured
    await request(app.getHttpServer())
      .get('/api/v1/app/integrations/gmail/oauth-url')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('X-Branch-Id', branchId)
      .expect(503);

    // WhatsApp: opted-in marketing customer hits 503 WHATSAPP_NOT_CONFIGURED (honest missing credentials)
    await request(app.getHttpServer())
      .post('/api/v1/app/integrations/whatsapp/send')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        customerId,
        category: 'MARKETING_REFILL',
        templateName: 'refill_reminder',
        bodyPreview: 'Time for your monthly refill',
      })
      .expect(503);

    // Customer sends STOP -> DPDP marketing consent immediately revoked -> subsequent send blocked with 403
    const stopRes = await request(app.getHttpServer())
      .post('/api/v1/app/integrations/whatsapp/webhook')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ fromPhone: '9822011223', messageText: 'STOP' })
      .expect(201);
    expect(stopRes.body.data.dpdpMarketingConsent).toBe(false);

    const blockedRes = await request(app.getHttpServer())
      .post('/api/v1/app/integrations/whatsapp/send')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        customerId,
        category: 'MARKETING_REFILL',
        templateName: 'refill_reminder',
        bodyPreview: 'Time for your monthly refill',
      })
      .expect(403);
    expect(blockedRes.body.error.code).toBe('DPDP_CONSENT_REQUIRED');
  });
});
