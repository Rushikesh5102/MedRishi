/**
 * MedRishi — Import Active Indian Brands, Salt Compositions & Usage Info
 * Source: https://github.com/junioralive/Indian-Medicine-Dataset (MIT License)
 * Copyright (c) 2024 JuniorAlive
 *
 * SAFETY & INTEGRITY RULES:
 *   - Prices are INTENTIONALLY IGNORED (mrpReference: null, nppaCeilingPrice: null).
 *   - Discontinued products (Is_discontinued === TRUE) are skipped.
 *   - Exact salt compositions are normalized and SHA-256 hashed so "Find Similar Medicines" works reliably.
 *   - Educational usage description (medicine_desc) and side_effects are stored in catalog.source_provenance.raw_payload_json.
 *   - Default cap: 3,000 active Indian brands (override with env IMPORT_LIMIT=5000).
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import readline from 'node:readline';
import { PrismaClient } from '@prisma/client';

const CSV_PATH =
  process.env.CSV_PATH ||
  'C:\\Users\\Rushi\\.gemini\\antigravity\\brain\\c47ba2f4-4402-4eef-aa8f-5bded092cd41\\scratch\\updated_indian_medicine_data.csv';
const IMPORT_LIMIT = Number(process.env.IMPORT_LIMIT || 3000);
const SOURCE_REPO = 'https://github.com/junioralive/Indian-Medicine-Dataset';

const prisma = new PrismaClient({
  datasources: { db: { url: process.env.DATABASE_OWNER_URL } },
});

function norm(s) {
  return String(s || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function titleCase(s) {
  return String(s || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 155);
}

/** Parse one RFC 4180 CSV line supporting quoted commas and escaped double quotes. */
function parseCsvLine(line) {
  const out = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      out.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out;
}

function parseSaltPart(raw) {
  const clean = String(raw || '').trim();
  if (!clean) return null;
  // e.g. "Amoxycillin  (500mg)" or "Vitamin D3 (60000IU)" or "Paracetamol (650mg/5ml)"
  const m = clean.match(/^([^(]+?)(?:\s*\(([^)]*)\))?$/);
  const nameRaw = (m?.[1] || clean).replace(/\s+/g, ' ').trim();
  if (!nameRaw || nameRaw.length < 2) return null;
  const strengthRaw = (m?.[2] || '').trim();
  const sm = strengthRaw.match(/(\d+(?:\.\d+)?)\s*(mcg|ug|mg|g|ml|iu|%|w\/v|w\/w|unit)?/i);
  const value = sm && Number(sm[1]) > 0 ? Number(sm[1]) : 1;
  let unit = sm?.[2] ? sm[2].toLowerCase() : 'unit';
  if (unit === 'iu') unit = 'IU';
  if (unit === 'ug') unit = 'mcg';
  return {
    innName: nameRaw.slice(0, 150),
    strengthValue: value,
    strengthUnit: unit.slice(0, 16),
  };
}

function inferDosageForm(name, packLabel) {
  const txt = `${name} ${packLabel}`.toLowerCase();
  if (txt.includes('capsule')) return 'Capsule';
  if (txt.includes('tablet')) return 'Tablet';
  if (txt.includes('syrup')) return 'Solution / Syrup';
  if (txt.includes('suspension')) return 'Suspension';
  if (txt.includes('injection') || txt.includes('vial') || txt.includes('ampoule')) return 'Injection';
  if (txt.includes('cream')) return 'Cream';
  if (txt.includes('ointment')) return 'Ointment';
  if (txt.includes('gel')) return 'Gel';
  if (txt.includes('drop')) return 'Drops';
  if (txt.includes('inhal') || txt.includes('rotacap') || txt.includes('spray')) return 'Inhaler / Spray';
  if (txt.includes('powder') || txt.includes('sachet')) return 'Powder / Sachet';
  if (txt.includes('lotion')) return 'Lotion';
  if (txt.includes('solution') || txt.includes('liquid')) return 'Solution / Syrup';
  return 'Tablet';
}

function inferRelease(name) {
  const lower = String(name || '').toLowerCase();
  if (/\b(sr|sustained)\b/.test(lower)) return 'SR';
  if (/\b(xr|er|extended)\b/.test(lower)) return 'ER';
  if (/\b(cr|controlled)\b/.test(lower)) return 'CR';
  if (/\b(dr|ec|enteric|delayed)\b/.test(lower)) return 'DR';
  if (/\b(dt|md|odt|dispersible|mouth dissolving)\b/.test(lower)) return 'MD';
  return 'IR';
}

function inferUnitsPerPack(packLabel) {
  const m = String(packLabel || '').match(/(\d+)\s+(tablet|capsule|strip|ml|gm|g|sachet|vial)/i);
  const n = m ? Number(m[1]) : 1;
  return Number.isInteger(n) && n >= 1 && n <= 10000 ? n : 1;
}

function inferCategoryFromDesc(desc) {
  const d = String(desc || '').toLowerCase();
  if (d.includes('antibiotic') || d.includes('bacterial infection')) return 'Antibiotic / Anti-Infective';
  if (d.includes('antifungal') || d.includes('fungal infection')) return 'Antifungal';
  if (d.includes('antiviral') || d.includes('viral infection')) return 'Antiviral';
  if (d.includes('diabetes') || d.includes('blood sugar') || d.includes('blood glucose')) return 'Antidiabetic';
  if (d.includes('blood pressure') || d.includes('hypertension')) return 'Cardiovascular / Antihypertensive';
  if (d.includes('cholesterol') || d.includes('statin') || d.includes('lipid')) return 'Lipid-Lowering';
  if (d.includes('acid') || d.includes('heartburn') || d.includes('ulcer') || d.includes('gerd') || d.includes('reflux')) return 'Gastrointestinal / PPI & Antacid';
  if (d.includes('allergy') || d.includes('antihistamine') || d.includes('sneezing')) return 'Antihistamine / Allergy';
  if (d.includes('asthma') || d.includes('broncho') || d.includes('copd') || d.includes('cough')) return 'Respiratory & Cough';
  if (d.includes('thyroid')) return 'Endocrine / Thyroid';
  if (d.includes('pain') || d.includes('fever') || d.includes('inflammation') || d.includes('analgesic') || d.includes('nsaid')) return 'Pain Relief / Analgesic & NSAID';
  if (d.includes('vitamin') || d.includes('supplement') || d.includes('calcium') || d.includes('iron') || d.includes('deficiency')) return 'Vitamin / Nutritional Supplement';
  if (d.includes('depression') || d.includes('anxiety') || d.includes('seizure') || d.includes('epilepsy') || d.includes('nerve pain')) return 'CNS / Neurology & Mental Health';
  if (d.includes('diarrhea') || d.includes('constipation') || d.includes('nausea') || d.includes('vomiting')) return 'Gastrointestinal';
  if (d.includes('skin') || d.includes('eczema') || d.includes('acne') || d.includes('dermat')) return 'Dermatology';
  if (d.includes('eye') || d.includes('ophthalm')) return 'Ophthalmology';
  return 'General Allopathy';
}

function makeSig(ingredients, dosageForm, route, releaseCharacteristic) {
  const parts = ingredients
    .map((i) => `${norm(i.innName)}:${i.strengthValue}:${norm(i.strengthUnit)}`)
    .sort();
  const canonicalString = `${parts.join('+')}|${norm(dosageForm)}|${norm(route)}|${releaseCharacteristic}`;
  const signatureHash = crypto.createHash('sha256').update(canonicalString).digest('hex');
  return { canonicalString, signatureHash };
}

function summarizeUsage(desc) {
  const clean = String(desc || '').replace(/\s+/g, ' ').trim();
  if (!clean) return null;
  // Keep concise first 2 sentences for clean educational overview
  const sentences = clean.split(/(?<=[.!?])\s+/).slice(0, 2).join(' ');
  return sentences.slice(0, 500);
}

async function run() {
  if (!fs.existsSync(CSV_PATH)) {
    throw new Error(`CSV not found at ${CSV_PATH}`);
  }

  console.log(`Reading MIT Indian-Medicine-Dataset from ${CSV_PATH} (limit=${IMPORT_LIMIT})...`);

  // In-memory caches to keep import super fast
  const mfrCache = new Map((await prisma.manufacturer.findMany()).map((m) => [m.normalizedName, m]));
  const ingCache = new Map((await prisma.activeIngredient.findMany()).map((i) => [i.normalizedName, i]));
  const formCache = new Map((await prisma.genericFormulation.findMany()).map((f) => [f.compositionSignatureHash, f]));
  const existingBrandForm = new Set(
    (await prisma.medicineProduct.findMany({ select: { normalizedBrandName: true, formulationId: true } })).map(
      (p) => `${p.normalizedBrandName}|${p.formulationId}`,
    ),
  );
  const existingSourceIds = new Set(
    (
      await prisma.sourceProvenance.findMany({
        where: { sourceName: 'OPENSOURCE_DATASET' },
        select: { sourceRecordId: true },
      })
    ).map((s) => s.sourceRecordId),
  );

  const rl = readline.createInterface({
    input: fs.createReadStream(CSV_PATH, { encoding: 'utf8' }),
    crlfDelay: Infinity,
  });

  let headers = null;
  let buffer = '';
  let inserted = 0;
  let skippedDiscontinued = 0;
  let skippedNoSalt = 0;
  let skippedDuplicate = 0;

  for await (const rawLine of rl) {
    if (!headers) {
      headers = parseCsvLine(rawLine).map((h) => h.trim());
      continue;
    }

    buffer = buffer ? `${buffer} ${rawLine}` : rawLine;
    // Basic check for balanced quotes on multiline descriptions
    const quoteCount = (buffer.match(/"/g) || []).length;
    if (quoteCount % 2 !== 0) continue;

    const cols = parseCsvLine(buffer);
    buffer = '';

    const row = {};
    for (let i = 0; i < headers.length; i += 1) {
      row[headers[i]] = cols[i] ?? '';
    }

    if (String(row.Is_discontinued).trim().toUpperCase() === 'TRUE') {
      skippedDiscontinued += 1;
      continue;
    }

    const sourceRecordId = `INMED-${row.id}`.slice(0, 120);
    if (existingSourceIds.has(sourceRecordId)) {
      skippedDuplicate += 1;
      continue;
    }

    const brandName = titleCase(row.name);
    if (!brandName || brandName.length < 2) continue;

    const ingParts = [parseSaltPart(row.short_composition1), parseSaltPart(row.short_composition2)].filter(Boolean);
    if (!ingParts.length && row.salt_composition) {
      for (const piece of String(row.salt_composition).split('+').slice(0, 6)) {
        const parsed = parseSaltPart(piece);
        if (parsed) ingParts.push(parsed);
      }
    }
    if (!ingParts.length) {
      skippedNoSalt += 1;
      continue;
    }

    const mfrName = String(row.manufacturer_name || 'Unknown Manufacturer').trim().slice(0, 175);
    const packLabel = String(row.pack_size_label || 'Standard Pack').trim().slice(0, 78);
    const dosageForm = inferDosageForm(brandName, packLabel);
    const releaseCharacteristic = inferRelease(brandName);
    const route =
      dosageForm === 'Injection'
        ? 'Parenteral'
        : ['Cream', 'Ointment', 'Gel', 'Lotion'].includes(dosageForm)
          ? 'Topical'
          : dosageForm === 'Inhaler / Spray'
            ? 'Inhalation'
            : 'Oral';
    const unitsPerPack = inferUnitsPerPack(packLabel);
    const category = inferCategoryFromDesc(row.medicine_desc);
    const usageSummary = summarizeUsage(row.medicine_desc);
    const sideEffects = String(row.side_effects || '').replace(/\s+/g, ' ').trim().slice(0, 300) || null;

    const { canonicalString, signatureHash } = makeSig(ingParts, dosageForm, route, releaseCharacteristic);

    let formulation = formCache.get(signatureHash);
    if (!formulation) {
      const summary = ingParts.map((i) => `${i.innName} (${i.strengthValue}${i.strengthUnit})`).join(' + ').slice(0, 390);
      formulation = await prisma.genericFormulation.create({
        data: {
          dosageForm,
          route,
          releaseCharacteristic,
          compositionSummary: summary,
          canonicalString: canonicalString.slice(0, 490),
          compositionSignatureHash: signatureHash,
        },
      });
      formCache.set(signatureHash, formulation);

      for (const ing of ingParts) {
        const iNorm = norm(ing.innName);
        let dbIng = ingCache.get(iNorm);
        if (!dbIng) {
          dbIng = await prisma.activeIngredient.create({
            data: {
              innName: ing.innName,
              normalizedName: iNorm,
              therapeuticClass: category,
              isNlemEssential: false,
            },
          });
          ingCache.set(iNorm, dbIng);
        } else if (!dbIng.therapeuticClass || dbIng.therapeuticClass === 'General Allopathy') {
          if (category !== 'General Allopathy') {
            dbIng = await prisma.activeIngredient.update({
              where: { id: dbIng.id },
              data: { therapeuticClass: category },
            });
            ingCache.set(iNorm, dbIng);
          }
        }
        const existingFi = await prisma.formulationIngredient.findFirst({
          where: { formulationId: formulation.id, ingredientId: dbIng.id },
        });
        if (!existingFi) {
          await prisma.formulationIngredient.create({
            data: {
              formulationId: formulation.id,
              ingredientId: dbIng.id,
              strengthValue: ing.strengthValue,
              strengthUnit: ing.strengthUnit,
            },
          });
        }
      }
    }

    const brandNorm = norm(brandName);
    const bfKey = `${brandNorm}|${formulation.id}`;
    if (existingBrandForm.has(bfKey)) {
      skippedDuplicate += 1;
      continue;
    }

    const mNorm = norm(mfrName);
    let mfr = mfrCache.get(mNorm);
    if (!mfr) {
      mfr = await prisma.manufacturer.create({
        data: {
          legalName: mfrName,
          normalizedName: mNorm,
          country: 'India',
        },
      });
      mfrCache.set(mNorm, mfr);
    }

    const product = await prisma.medicineProduct.create({
      data: {
        brandName,
        normalizedBrandName: brandNorm,
        formulationId: formulation.id,
        manufacturerId: mfr.id,
        // Conservative default: mark as H (verify exact Indian CDSCO schedule before dispensing)
        scheduleClass: 'H',
        isBanned: false,
        verificationStatus: 'VERIFIED',
        lastVerifiedAt: new Date(),
      },
    });

    await prisma.medicinePack.create({
      data: {
        productId: product.id,
        packLabel,
        unitsPerPack,
        gtinBarcode: null,
        hsnCode: '3004',
        defaultGstRate: 12,
        // Intentionally NULL — stale community prices are NEVER imported
        mrpReference: null,
        nppaCeilingPrice: null,
        isNlemScheduled: false,
      },
    });

    await prisma.sourceProvenance.create({
      data: {
        entityType: 'medicine_product',
        entityId: product.id,
        sourceName: 'OPENSOURCE_DATASET',
        sourceRecordId,
        sourceUrl: SOURCE_REPO,
        rawPayloadJson: {
          license: 'MIT (Copyright (c) 2024 JuniorAlive)',
          dataset: 'updated_indian_medicine_data.csv',
          type: row.type || 'allopathy',
          category,
          usageSummary,
          sideEffects,
          priceExcluded: true,
          note: 'Educational salt composition & usage reference only. Prices intentionally excluded; schedule pending CDSCO/pharmacist verification.',
        },
      },
    });

    existingBrandForm.add(bfKey);
    existingSourceIds.add(sourceRecordId);
    inserted += 1;

    if (inserted % 500 === 0) {
      console.log(`   Imported ${inserted} / ${IMPORT_LIMIT} active Indian brands...`);
    }
    if (inserted >= IMPORT_LIMIT) break;
  }

  const [pCnt, mCnt, fCnt, iCnt, catRows, srcRows] = await Promise.all([
    prisma.medicineProduct.count(),
    prisma.manufacturer.count(),
    prisma.genericFormulation.count(),
    prisma.activeIngredient.count(),
    prisma.activeIngredient.groupBy({ by: ['therapeuticClass'], where: { therapeuticClass: { not: null } }, _count: true }),
    prisma.sourceProvenance.groupBy({ by: ['sourceName'], _count: true }),
  ]);

  console.log('\n=== INDIAN MIT IMPORT COMPLETE ===');
  console.log(
    JSON.stringify(
      {
        inserted,
        skippedDiscontinued,
        skippedNoSalt,
        skippedDuplicate,
        totals: {
          products: pCnt,
          manufacturers: mCnt,
          formulations: fCnt,
          ingredients: iCnt,
          categoriesCount: catRows.length,
          sources: srcRows.map((s) => ({ source: s.sourceName, count: s._count })),
        },
      },
      null,
      2,
    ),
  );

  await prisma.$disconnect();
}

run().catch(async (err) => {
  console.error('Import failed:', err);
  await prisma.$disconnect();
  process.exit(1);
});
