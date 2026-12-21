import { config as loadDotenv } from 'dotenv';
import { resolve } from 'node:path';
loadDotenv({ path: resolve(__dirname, '../../../.env') });

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../dist/app.module.js';
import { configureApp } from '../dist/app.factory.js';

describe('Phase 9 Security Hardening, CORS, Headers, Validation & Health Readiness', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('enforces Helmet security headers and strict CORS origin allowlist', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/health/live')
      .set('Origin', 'http://localhost:3000')
      .expect(200);

    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(res.headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:3000');

    // Disallowed origin must be rejected cleanly by CORS with 403 Forbidden
    const blocked = await request(app.getHttpServer())
      .get('/api/v1/health/live')
      .set('Origin', 'https://evil.example.com');
    expect(blocked.status).toBe(403);
    expect(blocked.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('verifies PostgreSQL and Redis readiness via /health/ready', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/health/ready')
      .expect(200);

    expect(res.body.data.status).toBe('ready');
    expect(res.body.data.checks.postgres.status).toBe('up');
    expect(res.body.data.checks.redis.status).toBe('up');
  });

  it('rejects malformed UUIDs and unauthenticated private routes without leaking internal stack traces', async () => {
    const badUuid = await request(app.getHttpServer())
      .get('/api/v1/public/medicines/packs/not-a-uuid')
      .expect(400);
    expect(JSON.stringify(badUuid.body)).not.toContain('prisma');
    expect(JSON.stringify(badUuid.body)).not.toContain('SELECT ');

    await request(app.getHttpServer()).get('/api/v1/app/medicines').expect(401);
    await request(app.getHttpServer()).get('/api/v1/platform/organizations').expect(401);
  });
});
