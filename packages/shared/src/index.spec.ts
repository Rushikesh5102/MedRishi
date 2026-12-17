import { describe, expect, it } from 'vitest';
import {
  ALL_PERMISSION_KEYS,
  DEFAULT_PHARMACY_ROLES,
  PERMISSION_CATALOG,
  allocateFefoBatches,
  calculateEffectivePurchaseUnitCost,
  calculateGstInclusiveLine,
  computeCompositionSignature,
  generateUuidV7,
  normalizeInnName,
  standardizeStrength,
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

  it('calculates Indian GST-inclusive intra-state and inter-state retail lines accurately', () => {
    const intra = calculateGstInclusiveLine({
      quantity: 2,
      unitPriceInclusiveOfGst: 112,
      discountPct: 0,
      gstRate: 12,
      isInterState: false,
    });
    expect(intra.netPayable).toBe(224);
    expect(intra.taxableValue).toBe(200);
    expect(intra.cgstAmount).toBe(12);
    expect(intra.sgstAmount).toBe(12);
    expect(intra.igstAmount).toBe(0);

    const inter = calculateGstInclusiveLine({
      quantity: 1,
      unitPriceInclusiveOfGst: 105,
      discountPct: 0,
      gstRate: 5,
      isInterState: true,
    });
    expect(inter.taxableValue).toBe(100);
    expect(inter.igstAmount).toBe(5);
    expect(inter.cgstAmount).toBe(0);
  });

  it('calculates effective unit cost with pharma free quantity schemes', () => {
    const res = calculateEffectivePurchaseUnitCost({
      billedQtyUnits: 10,
      freeQtyUnits: 2,
      purchaseRatePerUnit: 120,
      discountPct: 0,
      gstRate: 12,
    });
    expect(res.taxableAmount).toBe(1200);
    expect(res.gstAmount).toBe(144);
    expect(res.effectiveUnitCost).toBe(100);
  });

  it('allocates batches strictly by FEFO and excludes expired or quarantined stock', () => {
    const today = new Date('2026-12-17T00:00:00Z');
    const result = allocateFefoBatches(
      [
        { id: 'exp', batchNumber: 'B-OLD', expiryDate: '2026-11-30', currentQtyUnits: 50, isQuarantined: false },
        { id: 'quar', batchNumber: 'B-QUAR', expiryDate: '2027-01-30', currentQtyUnits: 50, isQuarantined: true },
        { id: 'later', batchNumber: 'B-DEC27', expiryDate: '2027-12-31', currentQtyUnits: 20, isQuarantined: false },
        { id: 'soon', batchNumber: 'B-MAR27', expiryDate: '2027-03-31', currentQtyUnits: 5, isQuarantined: false },
      ],
      12,
      today,
    );

    expect(result.remainingShortfall).toBe(0);
    expect(result.allocations).toEqual([
      { batchId: 'soon', batchNumber: 'B-MAR27', allocatedUnits: 5 },
      { batchId: 'later', batchNumber: 'B-DEC27', allocatedUnits: 7 },
    ]);
  });

  it('produces identical composition hashes for equivalent INNs/units and distinct hashes for salt/release differences', async () => {
    expect(normalizeInnName('Acetaminophen')).toBe('paracetamol');
    expect(standardizeStrength(0.5, 'g')).toEqual({ value: 500, unit: 'mg' });

    const sig1 = await computeCompositionSignature({
      ingredients: [{ innName: 'Acetaminophen', strengthValue: 0.5, strengthUnit: 'g' }],
      dosageForm: 'Tablet',
      route: 'Oral',
      releaseCharacteristic: 'IR',
    });
    const sig2 = await computeCompositionSignature({
      ingredients: [{ innName: 'Paracetamol', strengthValue: 500, strengthUnit: 'mg' }],
      dosageForm: 'tablet',
      route: 'oral',
      releaseCharacteristic: 'IR',
    });
    expect(sig1.signatureHash).toBe(sig2.signatureHash);

    const sigSr = await computeCompositionSignature({
      ingredients: [{ innName: 'Paracetamol', strengthValue: 500, strengthUnit: 'mg' }],
      dosageForm: 'Tablet',
      route: 'Oral',
      releaseCharacteristic: 'SR',
    });
    expect(sigSr.signatureHash).not.toBe(sig1.signatureHash);
  });
});
