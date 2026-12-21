import { config as loadDotenv } from 'dotenv';
import { resolve } from 'node:path';
loadDotenv({ path: resolve(__dirname, '../../../.env') });

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../dist/app.module.js';
import { configureApp } from '../dist/app.factory.js';

describe('Phase 8 Public Portal, Unauthenticated Medicine Search, Comparison & Schema Isolation', () => {
  let app: INestApplication;
  const suffix = Date.now().toString(36);
  let packId1 = '';
  let packId2 = '';
  let privateTenantBrand = `PrivateTenantOnly-${suffix}`;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();

    // Seed 2 verified catalog packs via Platform Curator + 1 private tenant medicine
    const pLogin = await request(app.getHttpServer())
      .post('/api/v1/platform/auth/login')
      .send({
        email: process.env.SEED_PLATFORM_ADMIN_EMAIL ?? 'platform-admin@medrishi.local',
        password: process.env.SEED_PLATFORM_ADMIN_PASSWORD ?? 'MedRishi@Platform2026!',
      })
      .expect(200);
    const platformToken = pLogin.body.data.accessToken;

    const sub1 = await request(app.getHttpServer())
      .post('/api/v1/platform/catalog/candidates')
      .set('Authorization', `Bearer ${platformToken}`)
      .send({
        sourceName: 'CDSCO',
        sourceRecordId: `P8-REC1-${suffix}`,
        brandName: `PubCalpol-${suffix}`,
        manufacturerName: `PubGSK-${suffix}`,
        dosageForm: 'Tablet',
        route: 'Oral',
        releaseCharacteristic: 'IR',
        scheduleClass: 'OTC',
        packLabel: 'Strip of 15',
        unitsPerPack: 15,
        gtinBarcode: `8908880001${suffix.slice(-3)}`,
        mrpReference: 32,
        nppaCeilingPrice: 30,
        isNlemScheduled: true,
        ingredients: [{ innName: `PubPara-${suffix}`, strengthValue: 500, strengthUnit: 'mg' }],
      })
      .expect(201);

    const app1 = await request(app.getHttpServer())
      .post(`/api/v1/platform/catalog/candidates/${sub1.body.data.id}/review`)
      .set('Authorization', `Bearer ${platformToken}`)
      .send({ decision: 'APPROVE' })
      .expect(201);
    packId1 = app1.body.data.promotedPackId;

    const sub2 = await request(app.getHttpServer())
      .post('/api/v1/platform/catalog/candidates')
      .set('Authorization', `Bearer ${platformToken}`)
      .send({
        sourceName: 'NPPA',
        sourceRecordId: `P8-REC2-${suffix}`,
        brandName: `PubDolo-${suffix}`,
        manufacturerName: `PubMicro-${suffix}`,
        dosageForm: 'Tablet',
        route: 'Oral',
        releaseCharacteristic: 'IR',
        scheduleClass: 'OTC',
        packLabel: 'Strip of 15',
        unitsPerPack: 15,
        mrpReference: 34,
        ingredients: [{ innName: `PubPara-${suffix}`, strengthValue: 500, strengthUnit: 'mg' }],
      })
      .expect(201);

    const app2 = await request(app.getHttpServer())
      .post(`/api/v1/platform/catalog/candidates/${sub2.body.data.id}/review`)
      .set('Authorization', `Bearer ${platformToken}`)
      .send({ decision: 'APPROVE' })
      .expect(201);
    packId2 = app2.body.data.promotedPackId;

    // Create a tenant org and private tenant medicine that must NEVER appear in /public/*
    await request(app.getHttpServer())
      .post('/api/v1/platform/organizations')
      .set('Authorization', `Bearer ${platformToken}`)
      .send({
        name: `Phase8 Private Org ${suffix}`,
        legalEntityName: `Phase8 Private Pvt Ltd ${suffix}`,
        slug: `p8-org-${suffix}`,
        planCode: 'GROWTH',
        initialBranch: {
          code: 'P8B1',
          name: 'Phase8 Main',
          stateCode: '27',
          city: 'Pune',
          addressLine1: '10 JM Road',
          pincode: '411004',
        },
        ownerUser: {
          fullName: 'Phase8 Owner',
          email: `p8.owner.${suffix}@test.local`,
          password: 'Password@123',
        },
      })
      .expect(201);

    const tLogin = await request(app.getHttpServer())
      .post('/api/v1/app/auth/login')
      .send({ email: `p8.owner.${suffix}@test.local`, password: 'Password@123' })
      .expect(200);

    await request(app.getHttpServer())
      .post('/api/v1/app/medicines')
      .set('Authorization', `Bearer ${tLogin.body.data.accessToken}`)
      .send({
        localSku: `PRIV-${suffix}`,
        brandName: privateTenantBrand,
        genericComposition: 'Private Secret Composition',
        hsnCode: '3004',
        gstRate: 12,
        scheduleClass: 'OTC',
      })
      .expect(201);
  });

  afterAll(async () => {
    await app.close();
  });

  it('allows unauthenticated medicine search, detail, and comparison without exposing tenant data', async () => {
    const searchRes = await request(app.getHttpServer())
      .get(`/api/v1/public/medicines/search?q=PubCalpol-${suffix}&type=brand`)
      .expect(200);

    expect(searchRes.body.data.items.length).toBe(1);
    expect(searchRes.body.data.items[0].packId).toBe(packId1);
    expect(searchRes.body.data.medicalDisclaimer).toContain('does not prescribe medicines');

    // Private tenant medicine must never appear in public search
    const privSearch = await request(app.getHttpServer())
      .get(`/api/v1/public/medicines/search?q=${encodeURIComponent(privateTenantBrand)}`)
      .expect(200);
    expect(privSearch.body.data.items.length).toBe(0);

    // Detail + Compare
    const detailRes = await request(app.getHttpServer())
      .get(`/api/v1/public/medicines/packs/${packId1}`)
      .expect(200);
    expect(detailRes.body.data.nppaCeilingPrice).toBe(30);
    expect(detailRes.body.data.sources.length).toBeGreaterThanOrEqual(1);

    const compareRes = await request(app.getHttpServer())
      .get(`/api/v1/public/medicines/compare?ids=${packId1},${packId2}`)
      .expect(200);
    expect(compareRes.body.data.comparedCount).toBe(2);
  });

  it('serves unauthenticated educational conditions and safety notices with non-prescriptive notices', async () => {
    const condRes = await request(app.getHttpServer())
      .get('/api/v1/public/conditions?q=Diabetes')
      .expect(200);
    expect(condRes.body.data.length).toBeGreaterThanOrEqual(1);
    expect(condRes.body.data[0].nonPrescriptiveNotice).toContain('does not prescribe medicines');

    const noticesRes = await request(app.getHttpServer())
      .get('/api/v1/public/safety-notices')
      .expect(200);
    expect(noticesRes.body.data.notices.length).toBeGreaterThanOrEqual(1);
    expect(noticesRes.body.data.faqs.length).toBeGreaterThanOrEqual(1);
  });
});
