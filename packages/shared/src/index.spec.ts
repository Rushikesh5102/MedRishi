import { describe, expect, it } from 'vitest';
import {
  ALL_PERMISSION_KEYS,
  DEFAULT_PHARMACY_ROLES,
  PERMISSION_CATALOG,
  generateUuidV7,
} from './index.js';

describe('@medrishi/shared', () => {
  it('generates valid RFC 9562 UUIDv7 strings with version 7 and monotonic ordering', async () => {
    const first = generateUuidV7();
    await new Promise((r) => setTimeout(r, 2));
    const second = generateUuidV7();

    const uuidV7Regex = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
    expect(first).toMatch(uuidV7Regex);
    expect(second).toMatch(uuidV7Regex);
    expect(second > first).toBe(true);
  });

  it('defines 8 default pharmacy roles with valid permission keys', () => {
    expect(DEFAULT_PHARMACY_ROLES).toHaveLength(8);
    expect(PERMISSION_CATALOG.length).toBe(ALL_PERMISSION_KEYS.length);
    for (const role of DEFAULT_PHARMACY_ROLES) {
      expect(role.permissions.length).toBeGreaterThan(0);
      for (const perm of role.permissions) {
        expect(ALL_PERMISSION_KEYS).toContain(perm);
      }
    }
  });
});
