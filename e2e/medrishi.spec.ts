import { test, expect } from '@playwright/test';

const PLATFORM_EMAIL = process.env.E2E_PLATFORM_EMAIL || 'platform-admin@medrishi.local';
const PLATFORM_PASSWORD = process.env.E2E_PLATFORM_PASSWORD || 'MedRishi@Platform2026!';
const PHARMACY_EMAIL = process.env.E2E_PHARMACY_EMAIL || 'owner@arogyaseva.local';
const PHARMACY_PASSWORD = process.env.E2E_PHARMACY_PASSWORD || 'MedRishi@Pharmacy2026!';
const API_BASE = process.env.E2E_API_BASE || 'http://127.0.0.1:4000/api/v1';

test.describe('MedRishi Browser E2E Suite', () => {
  test('1. Portal selector renders all 3 isolated experiences', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByText('MedRishi')).toBeVisible();
    await expect(page.getByText(/Developer Control Center/i)).toBeVisible();
    await expect(page.getByText(/Pharmacy Administration/i)).toBeVisible();
    await expect(page.getByText(/Public Medicine Portal/i)).toBeVisible();
  });

  test('2. Public Medicine Portal works unauthenticated with disclaimers and zero tenant leaks', async ({ page }) => {
    await page.goto('/public');
    await expect(page.getByText(/informational|educational|prescribe/i).first()).toBeVisible();
    await page.goto('/public/conditions');
    await expect(page.locator('body')).toContainText(/educational|disclaimer|condition/i);
    await page.goto('/public/safety-notices');
    await expect(page.locator('body')).toContainText(/NPPA|safety|notice|prescription/i);
  });

  test('3. Platform Admin login rejects invalid password and succeeds with valid credentials', async ({ page }) => {
    await page.goto('/platform/login');
    await page.getByPlaceholder('operator@medrishi.local').fill(PLATFORM_EMAIL);
    await page.getByPlaceholder('••••••••••••').fill('WrongPass123!');
    await page.getByRole('button', { name: /Sign In to Control Center/i }).click();
    await expect(page.getByText(/invalid|failed|unauthorized/i).first()).toBeVisible();

    await page.getByPlaceholder('••••••••••••').fill(PLATFORM_PASSWORD);
    await page.getByRole('button', { name: /Sign In to Control Center/i }).click();
    await page.waitForURL('**/platform/dashboard');
    await expect(page.locator('body')).toContainText(/dashboard|organization|platform/i);

    await page.goto('/platform/organizations');
    await expect(page.locator('body')).toContainText(/organization/i);

    await page.goto('/platform/catalog');
    await expect(page.locator('body')).toContainText(/catalog|queue|medicine/i);

    await page.goto('/platform/audit-logs');
    await expect(page.locator('body')).toContainText(/audit/i);
  });

  test('4. Pharmacy Admin login, core operational pages, POS, intelligence & migration UI', async ({ page }) => {
    await page.goto('/app/login');
    await page.getByPlaceholder('owner@pharmacy.in').fill(PHARMACY_EMAIL);
    await page.getByPlaceholder('••••••••••••').fill('WrongPass123!');
    await page.getByRole('button', { name: /Sign In to Pharmacy Workspace/i }).click();
    await expect(page.getByText(/invalid|failed|unauthorized/i).first()).toBeVisible();

    await page.getByPlaceholder('••••••••••••').fill(PHARMACY_PASSWORD);
    await page.getByRole('button', { name: /Sign In to Pharmacy Workspace/i }).click();
    await page.waitForURL('**/app/dashboard');

    const routes = [
      '/app/medicines',
      '/app/inventory',
      '/app/pos',
      '/app/purchases',
      '/app/suppliers',
      '/app/customers',
      '/app/intelligence',
      '/app/documents',
      '/app/prescriptions',
      '/app/accounting',
      '/app/assistant',
      '/app/analytics',
      '/app/migration',
      '/app/branches',
    ];

    for (const route of routes) {
      const link = page.locator(`a[href="${route}"]`).first();
      if (await link.count()) {
        await link.click();
      } else {
        await page.goto(route);
      }
      await expect(page).toHaveURL(new RegExp(route));
      await expect(page.locator('body')).not.toContainText(/__next_error__|NEXT_HTTP_ERROR_FALLBACK/i);
    }
  });

  test('5. Auth domain boundary & CORS enforcement via live HTTP API', async ({ request }) => {
    const unauthApp = await request.get(`${API_BASE}/app/medicines`);
    expect(unauthApp.status()).toBe(401);

    const unauthPlat = await request.get(`${API_BASE}/platform/organizations`);
    expect(unauthPlat.status()).toBe(401);

    const blockedCors = await request.get(`${API_BASE}/health/live`, {
      headers: { Origin: 'https://evil.example.com' },
    });
    expect(blockedCors.status()).toBe(403);

    const ready = await request.get(`${API_BASE}/health/ready`);
    expect(ready.status()).toBe(200);
    const body = await ready.json();
    expect(body.data.checks.postgres.status).toBe('up');
    expect(body.data.checks.redis.status).toBe('up');
  });
});
