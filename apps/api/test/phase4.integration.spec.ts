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

describe('Phase 4 Global Medicine Catalog, Ingestion Queue & 4-Category Intelligence', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  const suffix = Date.now().toString(36);
  let platformToken = '';
  let tenantToken = '';
  let branchId = '';
  let supplierId = '';

  let packAId = '';
  let packBId = '';
  let packCId = '';
  let packDId = '';
  let packTherId = '';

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

    const createOrg = await request(app.getHttpServer())
      .post('/api/v1/platform/organizations')
      .set('Authorization', `Bearer ${platformToken}`)
      .send({
        name: `Phase4 Pharmacy ${suffix}`,
        legalEntityName: `Phase4 Healthcare Pvt Ltd ${suffix}`,
        slug: `p4-pharma-${suffix}`,
        planCode: 'GROWTH',
        initialBranch: {
          code: 'P4B1',
          name: 'Phase4 Main',
          stateCode: '27',
          city: 'Pune',
          addressLine1: '15 JM Road',
          pincode: '411004',
        },
        ownerUser: {
          fullName: 'Phase4 Owner',
          email: `p4.owner.${suffix}@test.local`,
          password: 'Phase4Owner@2026',
        },
      })
      .expect(201);
    branchId = createOrg.body.data.branches[0].id;

    const tLogin = await request(app.getHttpServer())
      .post('/api/v1/app/auth/login')
      .send({ email: `p4.owner.${suffix}@test.local`, password: 'Phase4Owner@2026' })
      .expect(200);
    tenantToken = tLogin.body.data.accessToken;

    const supRes = await request(app.getHttpServer())
      .post('/api/v1/app/suppliers')
      .set('Authorization', `Bearer ${tenantToken}`)
      .send({ name: `P4 Supplier ${suffix}`, stateCode: '27' })
      .expect(201);
    supplierId = supRes.body.data.id;
  });

  afterAll(async () => {
    await app.close();
  });

  it('reports honest provider status and enforces human curator approval before catalog visibility', async () => {
    const provRes = await request(app.getHttpServer())
      .get('/api/v1/platform/catalog/providers')
      .set('Authorization', `Bearer ${platformToken}`)
      .expect(200);
    const drugSetu = provRes.body.data.providers.find((p: { id: string }) => p.id === 'DRUGSETU');
    expect(drugSetu.status).toBe(process.env.DRUGSETU_API_KEY ? 'CONFIGURED' : 'NOT_CONFIGURED');

    const submitAndApprove = async (payload: Record<string, unknown>) => {
      const sub = await request(app.getHttpServer())
        .post('/api/v1/platform/catalog/candidates')
        .set('Authorization', `Bearer ${platformToken}`)
        .send(payload)
        .expect(201);
      expect(sub.body.data.status).toBe('PENDING_REVIEW');

      const rev = await request(app.getHttpServer())
        .post(`/api/v1/platform/catalog/candidates/${sub.body.data.id}/review`)
        .set('Authorization', `Bearer ${platformToken}`)
        .send({ decision: 'APPROVE', reviewNotes: 'Verified test fixture' })
        .expect(201);
      return rev.body.data.promotedPackId as string;
    };

    const tc = `Analgesic-${suffix}`;
    const baseInn = `TestPara-${suffix}`;
    packAId = await submitAndApprove({
      sourceName: 'CDSCO',
      sourceRecordId: `REC-A-${suffix}`,
      brandName: `BrandAlpha-${suffix}`,
      manufacturerName: `MfgOne-${suffix}`,
      dosageForm: 'Tablet',
      route: 'Oral',
      releaseCharacteristic: 'IR',
      scheduleClass: 'OTC',
      mrpReference: 30,
      ingredients: [{ innName: baseInn, strengthValue: 0.5, strengthUnit: 'g', therapeuticClass: tc }],
    });

    packBId = await submitAndApprove({
      sourceName: 'NPPA',
      sourceRecordId: `REC-B-${suffix}`,
      brandName: `BrandBeta-${suffix}`,
      manufacturerName: `MfgTwo-${suffix}`,
      dosageForm: 'Tablet',
      route: 'Oral',
      releaseCharacteristic: 'IR',
      scheduleClass: 'OTC',
      mrpReference: 25,
      ingredients: [{ innName: baseInn, strengthValue: 500, strengthUnit: 'mg', therapeuticClass: tc }],
    });

    packCId = await submitAndApprove({
      sourceName: 'CDSCO',
      sourceRecordId: `REC-C-${suffix}`,
      brandName: `BrandGammaSR-${suffix}`,
      manufacturerName: `MfgTwo-${suffix}`,
      dosageForm: 'Tablet',
      route: 'Oral',
      releaseCharacteristic: 'SR',
      scheduleClass: 'OTC',
      mrpReference: 45,
      ingredients: [{ innName: baseInn, strengthValue: 500, strengthUnit: 'mg', therapeuticClass: tc }],
    });

    packDId = await submitAndApprove({
      sourceName: 'CDSCO',
      sourceRecordId: `REC-D-${suffix}`,
      brandName: `BrandDelta650-${suffix}`,
      manufacturerName: `MfgOne-${suffix}`,
      dosageForm: 'Tablet',
      route: 'Oral',
      releaseCharacteristic: 'IR',
      scheduleClass: 'OTC',
      mrpReference: 35,
      ingredients: [{ innName: baseInn, strengthValue: 650, strengthUnit: 'mg', therapeuticClass: tc }],
    });

    packTherId = await submitAndApprove({
      sourceName: 'CDSCO',
      sourceRecordId: `REC-TH-${suffix}`,
      brandName: `TherIbu-${suffix}`,
      manufacturerName: `MfgOne-${suffix}`,
      dosageForm: 'Tablet',
      route: 'Oral',
      releaseCharacteristic: 'IR',
      scheduleClass: 'H',
      mrpReference: 40,
      ingredients: [{ innName: `Ibuprofen-${suffix}`, strengthValue: 400, strengthUnit: 'mg', therapeuticClass: tc }],
    });

    expect(packAId).toBeTruthy();
    expect(packBId).toBeTruthy();
    expect(packCId).toBeTruthy();
    expect(packDId).toBeTruthy();
    expect(packTherId).toBeTruthy();
  });

  it('separates Medicine Intelligence results into all 4 mandatory categories and supports comparison', async () => {
    // Import BrandAlpha into Tenant Medicine Master & stock 10 units via GRN
    const impRes = await request(app.getHttpServer())
      .post(`/api/v1/app/medicines/intelligence/import/${packAId}`)
      .set('Authorization', `Bearer ${tenantToken}`)
      .expect(201);
    const tenantMedId = impRes.body.data.id;

    await request(app.getHttpServer())
      .post('/api/v1/app/purchases/grns')
      .set('Authorization', `Bearer ${tenantToken}`)
      .set('X-Branch-Id', branchId)
      .send({
        supplierId,
        supplierInvoiceNo: `P4-INV-${suffix}`,
        supplierInvoiceDate: '2026-12-17',
        items: [
          {
            tenantMedicineId: tenantMedId,
            batchNumber: 'P4-B1',
            expiryDate: '2028-06-30',
            billedQtyUnits: 10,
            freeQtyUnits: 0,
            purchaseRatePerUnit: 20,
            mrpPerUnit: 30,
            gstRate: 12,
          },
        ],
      })
      .expect(201);

    // Search for BrandAlpha
    const searchRes = await request(app.getHttpServer())
      .get(`/api/v1/app/medicines/intelligence/search?q=BrandAlpha-${suffix}`)
      .set('Authorization', `Bearer ${tenantToken}`)
      .set('X-Branch-Id', branchId)
      .expect(200);

    const data = searchRes.body.data;
    expect(data.inInventory.some((x: { catalogPackId: string }) => x.catalogPackId === packAId)).toBe(true);
    expect(data.globalNotInInventory.some((x: { catalogPackId: string }) => x.catalogPackId === packBId)).toBe(true);
    expect(data.globalNotInInventory.some((x: { catalogPackId: string }) => x.catalogPackId === packAId)).toBe(false);

    const relatedSr = data.relatedCompositionMatches.find((x: { catalogPackId: string }) => x.catalogPackId === packCId);
    expect(relatedSr).toBeTruthy();
    expect(relatedSr.varianceReasons.some((r: string) => r.includes('release'))).toBe(true);

    const related650 = data.relatedCompositionMatches.find((x: { catalogPackId: string }) => x.catalogPackId === packDId);
    expect(related650).toBeTruthy();
    expect(related650.varianceReasons.some((r: string) => r.includes('strength'))).toBe(true);

    const therAlt = data.therapeuticAlternatives.find((x: { catalogPackId: string }) => x.catalogPackId === packTherId);
    expect(therAlt).toBeTruthy();
    expect(therAlt.regulatoryNotice).toContain('Requires Prescriber Authorization');
    expect(data.substitutionPolicyNotice).toContain('Pharmacy Practice Regulations, 2015');

    // Side-by-side comparison
    const cmpExact = await request(app.getHttpServer())
      .get(`/api/v1/app/medicines/intelligence/compare?packIds=${packAId},${packBId}`)
      .set('Authorization', `Bearer ${tenantToken}`)
      .expect(200);
    expect(cmpExact.body.data.differences[0]).toContain('identical');

    const cmpDiff = await request(app.getHttpServer())
      .get(`/api/v1/app/medicines/intelligence/compare?packIds=${packAId},${packCId}`)
      .set('Authorization', `Bearer ${tenantToken}`)
      .expect(200);
    expect(cmpDiff.body.data.differences.join(' ')).toContain('SR vs IR');
  });

  it('prevents tenants from mutating global catalog via API or direct PostgreSQL RLS', async () => {
    await request(app.getHttpServer())
      .post('/api/v1/platform/catalog/candidates')
      .set('Authorization', `Bearer ${tenantToken}`)
      .send({
        sourceName: 'MANUAL_CURATION',
        sourceRecordId: `HACK-${suffix}`,
        brandName: 'FakeDrug',
        manufacturerName: 'FakeMfg',
        dosageForm: 'Tablet',
        ingredients: [{ innName: 'Paracetamol', strengthValue: 500, strengthUnit: 'mg' }],
      })
      .expect(401);

    await expect(
      prisma.client.manufacturer.create({
        data: {
          id: generateUuidV7(),
          legalName: 'Unauthorized Corp',
          normalizedName: `unauth-${suffix}`,
        },
      }),
    ).rejects.toThrow();
  });
});
