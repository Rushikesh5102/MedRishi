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

describe('Phase 2 Integration, Auth Boundaries, Tenant Isolation & RBAC', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  const uniqueSuffix = Date.now().toString(36);
  let platformAccessToken = '';
  let platformRefreshCookie = '';

  let orgAlphaId = '';
  let orgAlphaBranch1Id = '';
  let orgAlphaBranch2Id = '';
  let orgAlphaOwnerToken = '';
  let orgAlphaOwnerRefreshCookie = '';

  let orgBetaId = '';
  let orgBetaBranch1Id = '';
  let orgBetaOwnerToken = '';

  let cashierToken = '';

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();

    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app.close();
  });

  it('reports healthy PostgreSQL and Redis via /api/v1/health/ready', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/health/ready').expect(200);
    expect(res.body.data.status).toBe('ready');
    expect(res.body.data.checks.postgres.status).toBe('up');
    expect(res.body.data.checks.redis.status).toBe('up');
  });

  it('authenticates platform admin and rejects invalid password while auditing failure', async () => {
    const badRes = await request(app.getHttpServer())
      .post('/api/v1/platform/auth/login')
      .send({ email: 'platform-admin@medrishi.local', password: 'WrongPassword123' })
      .expect(401);
    expect(badRes.body.error.code).toBe('INVALID_CREDENTIALS');

    const okRes = await request(app.getHttpServer())
      .post('/api/v1/platform/auth/login')
      .send({
        email: process.env.SEED_PLATFORM_ADMIN_EMAIL ?? 'platform-admin@medrishi.local',
        password: process.env.SEED_PLATFORM_ADMIN_PASSWORD ?? 'MedRishi@Platform2026!',
      })
      .expect(200);

    expect(okRes.body.data.accessToken).toBeTruthy();
    platformAccessToken = okRes.body.data.accessToken;
    const setCookie = okRes.headers['set-cookie'] as string[] | undefined;
    platformRefreshCookie = setCookie?.find((c) => c.startsWith('medrishi_platform_refresh=')) ?? '';
    expect(platformRefreshCookie).toContain('HttpOnly');

    // Verify failed login was audited without password leakage
    const auditRes = await request(app.getHttpServer())
      .get('/api/v1/platform/audit-logs?action=PLATFORM_AUTH_LOGIN_FAILED&limit=5')
      .set('Authorization', `Bearer ${platformAccessToken}`)
      .expect(200);
    expect(auditRes.body.data.length).toBeGreaterThanOrEqual(1);
    expect(JSON.stringify(auditRes.body.data)).not.toContain('WrongPassword123');
  });

  it('provisions two isolated pharmacy organizations (Alpha and Beta) via Developer Control Center', async () => {
    const createAlpha = await request(app.getHttpServer())
      .post('/api/v1/platform/organizations')
      .set('Authorization', `Bearer ${platformAccessToken}`)
      .send({
        name: `Alpha Meds ${uniqueSuffix}`,
        legalEntityName: `Alpha Healthcare Pvt Ltd ${uniqueSuffix}`,
        slug: `alpha-meds-${uniqueSuffix}`,
        planCode: 'GROWTH',
        initialBranch: {
          code: 'ALPH01',
          name: 'Alpha Branch 1',
          stateCode: '27',
          city: 'Mumbai',
          addressLine1: '101 Marine Drive',
          pincode: '400020',
        },
        ownerUser: {
          fullName: 'Alpha Owner',
          email: `alpha.owner.${uniqueSuffix}@test.local`,
          password: 'AlphaOwner@2026',
        },
      })
      .expect(201);

    orgAlphaId = createAlpha.body.data.id;
    orgAlphaBranch1Id = createAlpha.body.data.branches[0].id;

    const createBeta = await request(app.getHttpServer())
      .post('/api/v1/platform/organizations')
      .set('Authorization', `Bearer ${platformAccessToken}`)
      .send({
        name: `Beta Meds ${uniqueSuffix}`,
        legalEntityName: `Beta Healthcare Pvt Ltd ${uniqueSuffix}`,
        slug: `beta-meds-${uniqueSuffix}`,
        planCode: 'STARTER',
        initialBranch: {
          code: 'BETA01',
          name: 'Beta Branch 1',
          stateCode: '29',
          city: 'Bengaluru',
          addressLine1: '202 MG Road',
          pincode: '560001',
        },
        ownerUser: {
          fullName: 'Beta Owner',
          email: `beta.owner.${uniqueSuffix}@test.local`,
          password: 'BetaOwner@2026',
        },
      })
      .expect(201);

    orgBetaId = createBeta.body.data.id;
    orgBetaBranch1Id = createBeta.body.data.branches[0].id;

    // Platform details must NOT expose tenant employee PII
    expect(createAlpha.body.data.privacyNotice).toContain('isolated');
    expect(createAlpha.body.data.employees).toBeUndefined();
  });

  it('enforces strict boundary between Platform and Pharmacy authentication domains', async () => {
    const loginAlpha = await request(app.getHttpServer())
      .post('/api/v1/app/auth/login')
      .send({ email: `alpha.owner.${uniqueSuffix}@test.local`, password: 'AlphaOwner@2026' })
      .expect(200);
    orgAlphaOwnerToken = loginAlpha.body.data.accessToken;
    const setCookie = loginAlpha.headers['set-cookie'] as string[] | undefined;
    orgAlphaOwnerRefreshCookie = setCookie?.find((c) => c.startsWith('medrishi_tenant_refresh=')) ?? '';

    const loginBeta = await request(app.getHttpServer())
      .post('/api/v1/app/auth/login')
      .send({ email: `beta.owner.${uniqueSuffix}@test.local`, password: 'BetaOwner@2026' })
      .expect(200);
    orgBetaOwnerToken = loginBeta.body.data.accessToken;

    // Platform token rejected on Tenant API
    await request(app.getHttpServer())
      .get('/api/v1/app/dashboard')
      .set('Authorization', `Bearer ${platformAccessToken}`)
      .expect(401);

    // Tenant token rejected on Platform Control Center API
    await request(app.getHttpServer())
      .get('/api/v1/platform/organizations')
      .set('Authorization', `Bearer ${orgAlphaOwnerToken}`)
      .expect(401);
  });

  it('enforces strict cross-tenant isolation at API and PostgreSQL RLS layers', async () => {
    // Alpha cannot access Beta's branch even when passing Beta's branch UUID
    await request(app.getHttpServer())
      .get(`/api/v1/app/branches/${orgBetaBranch1Id}`)
      .set('Authorization', `Bearer ${orgAlphaOwnerToken}`)
      .expect(403);

    // Alpha cannot spoof Beta organization via header
    await request(app.getHttpServer())
      .get('/api/v1/app/branches')
      .set('Authorization', `Bearer ${orgAlphaOwnerToken}`)
      .set('x-organization-id', orgBetaId)
      .expect(403);

    // Alpha's branches list contains ONLY Alpha's branches, never Beta's
    const alphaBranches = await request(app.getHttpServer())
      .get('/api/v1/app/branches')
      .set('Authorization', `Bearer ${orgAlphaOwnerToken}`)
      .expect(200);
    expect(alphaBranches.body.data.every((b: { organizationId: string }) => b.organizationId === orgAlphaId)).toBe(true);

    // Direct DB query as runtime role WITHOUT RLS context must fail-closed (0 rows!)
    const rawOrgs = await prisma.client.organization.findMany();
    const rawBranches = await prisma.client.branch.findMany();
    const rawUsers = await prisma.client.tenantUser.findMany();
    expect(rawOrgs).toHaveLength(0);
    expect(rawBranches).toHaveLength(0);
    expect(rawUsers).toHaveLength(0);

    // Direct DB query WITH Alpha RLS context must never return Beta rows
    const alphaScopedUsers = await prisma.withTenant(orgAlphaId, (tx) => tx.tenantUser.findMany());
    expect(alphaScopedUsers.length).toBeGreaterThanOrEqual(1);
    expect(alphaScopedUsers.every((u) => u.organizationId === orgAlphaId)).toBe(true);
    expect(orgBetaOwnerToken).toBeTruthy();
  });

  it('enforces granular RBAC permissions, branch restrictions, and custom roles', async () => {
    // Owner creates Branch 2 in Alpha
    const branch2Res = await request(app.getHttpServer())
      .post('/api/v1/app/branches')
      .set('Authorization', `Bearer ${orgAlphaOwnerToken}`)
      .send({
        code: 'ALPH02',
        name: 'Alpha Branch 2',
        stateCode: '27',
        city: 'Thane',
        addressLine1: '502 Ghodbunder Road',
        pincode: '400607',
      })
      .expect(201);
    orgAlphaBranch2Id = branch2Res.body.data.id;

    // Fetch roles and find CASHIER
    const rolesRes = await request(app.getHttpServer())
      .get('/api/v1/app/roles')
      .set('Authorization', `Bearer ${orgAlphaOwnerToken}`)
      .expect(200);
    const cashierRole = rolesRes.body.data.roles.find((r: { code: string }) => r.code === 'CASHIER');
    expect(cashierRole).toBeTruthy();

    // Create Cashier restricted ONLY to Branch 1
    await request(app.getHttpServer())
      .post('/api/v1/app/employees')
      .set('Authorization', `Bearer ${orgAlphaOwnerToken}`)
      .send({
        fullName: 'Branch1 Cashier',
        email: `cashier.b1.${uniqueSuffix}@test.local`,
        password: 'Cashier@2026',
        roleId: cashierRole.id,
        branchAccessScope: 'ASSIGNED_BRANCHES',
        branchIds: [orgAlphaBranch1Id],
      })
      .expect(201);

    const cashierLogin = await request(app.getHttpServer())
      .post('/api/v1/app/auth/login')
      .send({ email: `cashier.b1.${uniqueSuffix}@test.local`, password: 'Cashier@2026' })
      .expect(200);
    cashierToken = cashierLogin.body.data.accessToken;

    // Cashier can access Branch 1
    await request(app.getHttpServer())
      .get(`/api/v1/app/branches/${orgAlphaBranch1Id}`)
      .set('Authorization', `Bearer ${cashierToken}`)
      .expect(200);

    // Cashier CANNOT access Branch 2 (same org, unauthorized branch!)
    await request(app.getHttpServer())
      .get(`/api/v1/app/branches/${orgAlphaBranch2Id}`)
      .set('Authorization', `Bearer ${cashierToken}`)
      .expect(403);

    // Cashier CANNOT access restricted admin routes (employees, roles, audit-logs, create branch)
    await request(app.getHttpServer())
      .get('/api/v1/app/employees')
      .set('Authorization', `Bearer ${cashierToken}`)
      .expect(403);
    await request(app.getHttpServer())
      .get('/api/v1/app/roles')
      .set('Authorization', `Bearer ${cashierToken}`)
      .expect(403);
    await request(app.getHttpServer())
      .get('/api/v1/app/audit-logs')
      .set('Authorization', `Bearer ${cashierToken}`)
      .expect(403);

    // Custom role creation & permission modification
    const customRoleRes = await request(app.getHttpServer())
      .post('/api/v1/app/roles')
      .set('Authorization', `Bearer ${orgAlphaOwnerToken}`)
      .send({
        name: `Auditor ${uniqueSuffix}`,
        permissions: ['audit.view', 'reports.view'],
      })
      .expect(201);

    const customRoleId = customRoleRes.body.data.id;
    await request(app.getHttpServer())
      .patch(`/api/v1/app/roles/${customRoleId}/permissions`)
      .set('Authorization', `Bearer ${orgAlphaOwnerToken}`)
      .send({ permissions: ['reports.view'] })
      .expect(200);
  });

  it('rotates refresh tokens, detects replay reuse, and revokes sessions on logout', async () => {
    // Rotate Tenant refresh token
    const refreshRes = await request(app.getHttpServer())
      .post('/api/v1/app/auth/refresh')
      .set('Cookie', orgAlphaOwnerRefreshCookie)
      .expect(200);
    const rotatedAccessToken = refreshRes.body.data.accessToken;
    expect(rotatedAccessToken).toBeTruthy();

    // Replay the ALREADY-ROTATED old cookie -> must trigger reuse detection and revoke family!
    const replayRes = await request(app.getHttpServer())
      .post('/api/v1/app/auth/refresh')
      .set('Cookie', orgAlphaOwnerRefreshCookie)
      .expect(401);
    expect(replayRes.body.error.code).toBe('TOKEN_REUSE_DETECTED');

    // Logout revokes active session immediately
    await request(app.getHttpServer())
      .post('/api/v1/app/auth/logout')
      .set('Authorization', `Bearer ${cashierToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .get('/api/v1/app/dashboard')
      .set('Authorization', `Bearer ${cashierToken}`)
      .expect(401);

    // Refresh platform token cleanly
    await request(app.getHttpServer())
      .post('/api/v1/platform/auth/refresh')
      .set('Cookie', platformRefreshCookie)
      .expect(200);
  });

  it('enforces append-only immutability on audit.audit_events', async () => {
    const anyAuditId = generateUuidV7();
    await expect(
      prisma.client.$executeRaw`UPDATE audit.audit_events SET action = 'TAMPERED' WHERE id = ${anyAuditId}::uuid`,
    ).rejects.toThrow();
    await expect(
      prisma.client.$executeRaw`DELETE FROM audit.audit_events WHERE id = ${anyAuditId}::uuid`,
    ).rejects.toThrow();
  });
});
