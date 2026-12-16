import { describe, expect, it } from 'vitest';
import { CryptoService } from './crypto.module.js';
import type { AppEnvConfig } from '@medrishi/config';

const mockConfig = {
  FIELD_ENCRYPTION_KEY: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
} as AppEnvConfig;

describe('CryptoService', () => {
  const crypto = new CryptoService(mockConfig);

  it('hashes and verifies passwords with Argon2id', async () => {
    const hash = await crypto.hashPassword('MedRishi!Strong2026');
    expect(hash).toMatch(/^\$argon2id\$/);
    expect(await crypto.verifyPassword(hash, 'MedRishi!Strong2026')).toBe(true);
    expect(await crypto.verifyPassword(hash, 'WrongPassword')).toBe(false);
  });

  it('encrypts and decrypts fields with AES-256-GCM authenticated encryption', () => {
    const cipher = crypto.encryptField('+919876543210');
    expect(cipher).not.toContain('9876543210');
    expect(crypto.decryptField(cipher)).toBe('+919876543210');
  });

  it('generates base32 TOTP secrets and verifies RFC 6238 codes', () => {
    const secret = crypto.generateTotpSecret();
    expect(secret).toMatch(/^[A-Z2-7]{32}$/);
    expect(crypto.verifyTotpCode(secret, '000000')).toBeTypeOf('boolean');
    expect(crypto.verifyTotpCode(secret, 'abc')).toBe(false);
  });
});
