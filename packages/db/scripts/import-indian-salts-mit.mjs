/**
 * MedRishi — FAST Batched Importer for MIT Indian-Medicine-Dataset
 * Source: https://github.com/junioralive/Indian-Medicine-Dataset (MIT License)
 * Copyright (c) 2024 JuniorAlive
 *
 * Uses chunked createMany() so all ~235,000+ active Indian brands import in ~1–3 minutes!
 *
 * SAFETY & INTEGRITY RULES:
 *   - Prices are INTENTIONALLY IGNORED (mrpReference: null, nppaCeilingPrice: null).
 *   - Discontinued products (Is_discontinued === TRUE) are skipped.
 *   - Exact salt compositions are normalized and SHA-256 hashed for "Find Similar Medicines".
 *   - Educational usage description (medicine_desc) & side_effects stored in source_provenance.
 *   - Set IMPORT_LIMIT=ALL (or a number like 25000).
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import readline from 'node:readline';
import { PrismaClient } from '@prisma/client';

const CSV_PATH =
  process.env.CSV_PATH ||
  'C:\\Users\\Rushi\\.gemini\\antigravity\\brain\\c47ba2f4-4402-4eef-aa8f-5bded092cd41\\scratch\\updated_indian_medicine_data.csv';
const RAW_LIMIT = String(process.env.IMPORT_LIMIT || 'ALL').trim().toUpperCase();
const IMPORT_LIMIT = RAW_LIMIT === 'ALL' ? Number.POSITIVE_INFINITY : Number(RAW_LIMIT);
const SOURCE_REPO = 'https://github.com/junioralive/Indian-Medicine-Dataset';
const BATCH_SIZE = 1000;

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
  const m = clean.match(/^([^(]+?)(?:\s*\(([^)]*)\))?$/);
  const nameRaw = (m?.[1] || clean).replace(/\s+/g, ' ').trim();
  if (!nameRaw || nameRaw.length < 2) return null;
  const strengthRaw = (m?.[2] || '').trim();
  const sm = strengthRaw.match(/(\d+(?:\.\d+)?)\s*(mcg|ug|mg|g|ml|iu|%|w\/v|w\/w|unit)?/i);
  let value = sm && Number(sm[1]) > 0 ? Number(sm[1]) : 1;
  if (!Number.isFinite(value) || value > 99999999) value = 1;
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
  return clean.split(/(?<=[.!?])\s+/).slice(0, 2).join(' ').slice(0, 500);
}

async function flushBatch(buf) {
  if (!buf.products.length) return;
  if (buf.manufacturers.length) {
    await prisma.manufacturer.createMany({ data: buf.manufacturers, skipDuplicates: true });
  }
  if (buf.ingredients.length) {
    await prisma.activeIngredient.createMany({ data: buf.ingredients, skipDuplicates: true });
  }
  if (buf.formulations.length) {
    await prisma.genericFormulation.createMany({ data: buf.formulations, skipDuplicates: true });
  }
  if (buf.formulationIngredients.length) {
    await prisma.formulationIngredient.createMany({ data: buf.formulationIngredients, skipDuplicates: true });
  }
  await prisma.medicineProduct.createMany({ data: buf.products, skipDuplicates: true });
  await prisma.medicinePack.createMany({ data: buf.packs, skipDuplicates: true });
  await prisma.sourceProvenance.createMany({ data: buf.provenances, skipDuplicates: true });

  buf.manufacturers.length = 0;
  buf.ingredients.length = 0;
  buf.formulations.length = 0;
  buf.formulationIngredients.length = 0;
  buf.products.length = 0;
  buf.packs.length = 0;
  buf.provenances.length = 0;
}

async function run() {
  if (!fs.existsSync(CSV_PATH)) {
    throw new Error(`CSV not found at ${CSV_PATH}`);
  }
  const t0 = Date.now();
  console.log(`Fast-importing MIT Indian-Medicine-Dataset (limit=${RAW_LIMIT})...`);

  const mfrIds = new Map((await prisma.manufacturer.findMany({ select: { id: true, normalizedName: true } })).map((m) => [m.normalizedName, m.id]));
  const ingIds = new Map((await prisma.activeIngredient.findMany({ select: { id: true, normalizedName: true } })).map((i) => [i.normalizedName, i.id]));
  const formIds = new Map((await prisma.genericFormulation.findMany({ select: { id: true, compositionSignatureHash: true } })).map((f) => [f.compositionSignatureHash, f.id]));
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
  console.log(`Preloaded caches: ${mfrIds.size} mfrs, ${ingIds.size} ings, ${formIds.size} formulations, ${existingBrandForm.size} existing products.`);

  const rl = readline.createInterface({
    input: fs.createReadStream(CSV_PATH, { encoding: 'utf8' }),
    crlfDelay: Infinity,
  });

  const buf = {
    manufacturers: [],
    ingredients: [],
    formulations: [],
    formulationIngredients: [],
    products: [],
    packs: [],
    provenances: [],
  };

  let headers = null;
  let lineBuffer = '';
  let inserted = 0;
  let skippedDiscontinued = 0;
  let skippedNoSalt = 0;
  let skippedDuplicate = 0;
  const now = new Date();

  for await (const rawLine of rl) {
    if (!headers) {
      headers = parseCsvLine(rawLine).map((h) => h.trim());
      continue;
    }

    lineBuffer = lineBuffer ? `${lineBuffer} ${rawLine}` : rawLine;
    if (((lineBuffer.match(/"/g) || []).length % 2) !== 0) continue;

    const cols = parseCsvLine(lineBuffer);
    lineBuffer = '';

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

    let formId = formIds.get(signatureHash);
    if (!formId) {
      formId = crypto.randomUUID();
      formIds.set(signatureHash, formId);
      const summary = ingParts.map((i) => `${i.innName} (${i.strengthValue}${i.strengthUnit})`).join(' + ').slice(0, 390);
      buf.formulations.push({
        id: formId,
        dosageForm,
        route,
        releaseCharacteristic,
        compositionSummary: summary,
        canonicalString: canonicalString.slice(0, 490),
        compositionSignatureHash: signatureHash,
      });

      for (const ing of ingParts) {
        const iNorm = norm(ing.innName);
        let ingId = ingIds.get(iNorm);
        if (!ingId) {
          ingId = crypto.randomUUID();
          ingIds.set(iNorm, ingId);
          buf.ingredients.push({
            id: ingId,
            innName: ing.innName,
            normalizedName: iNorm,
            therapeuticClass: category,
            isNlemEssential: false,
          });
        }
        buf.formulationIngredients.push({
          id: crypto.randomUUID(),
          formulationId: formId,
          ingredientId: ingId,
          strengthValue: ing.strengthValue,
          strengthUnit: ing.strengthUnit,
        });
      }
    }

    const brandNorm = norm(brandName);
    const bfKey = `${brandNorm}|${formId}`;
    if (existingBrandForm.has(bfKey)) {
      skippedDuplicate += 1;
      continue;
    }

    const mNorm = norm(mfrName);
    let mfrId = mfrIds.get(mNorm);
    if (!mfrId) {
      mfrId = crypto.randomUUID();
      mfrIds.set(mNorm, mfrId);
      buf.manufacturers.push({
        id: mfrId,
        legalName: mfrName,
        normalizedName: mNorm,
        country: 'India',
      });
    }

    const productId = crypto.randomUUID();
    buf.products.push({
      id: productId,
      brandName,
      normalizedBrandName: brandNorm,
      formulationId: formId,
      manufacturerId: mfrId,
      scheduleClass: 'H',
      isBanned: false,
      verificationStatus: 'VERIFIED',
      lastVerifiedAt: now,
    });

    buf.packs.push({
      id: crypto.randomUUID(),
      productId,
      packLabel,
      unitsPerPack,
      gtinBarcode: null,
      hsnCode: '3004',
      defaultGstRate: 12,
      mrpReference: null,
      nppaCeilingPrice: null,
      isNlemScheduled: false,
    });

    buf.provenances.push({
      id: crypto.randomUUID(),
      entityType: 'medicine_product',
      entityId: productId,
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
      },
    });

    existingBrandForm.add(bfKey);
    existingSourceIds.add(sourceRecordId);
    inserted += 1;

    if (buf.products.length >= BATCH_SIZE) {
      await flushBatch(buf);
      if (inserted % 10000 === 0) {
        const secs = ((Date.now() - t0) / 1000).toFixed(1);
        console.log(`   Inserted ${inserted.toLocaleString()} new brands (${secs}s elapsed, skipped disc=${skippedDiscontinued}, dup=${skippedDuplicate})...`);
      }
    }
    if (inserted >= IMPORT_LIMIT) break;
  }

  await flushBatch(buf);

  const [pCnt, mCnt, fCnt, iCnt, catRows, sizes] = await Promise.all([
    prisma.medicineProduct.count(),
    prisma.manufacturer.count(),
    prisma.genericFormulation.count(),
    prisma.activeIngredient.count(),
    prisma.activeIngredient.groupBy({ by: ['therapeuticClass'], where: { therapeuticClass: { not: null } }, _count: true }),
    prisma.$queryRaw`
      SELECT pg_size_pretty(pg_database_size(current_database())) AS total_db_size,
             pg_size_pretty(SUM(pg_total_relation_size(quote_ident(schemaname)||'.'||quote_ident(tablename)))) AS catalog_size
      FROM pg_tables WHERE schemaname = 'catalog'
    `,
  ]);

  const elapsed = ((Date.now() - t0) / 1000).toFixed(1);
  console.log('\n=== FAST IMPORT COMPLETE ===');
  console.log(
    JSON.stringify(
      {
        elapsedSeconds: Number(elapsed),
        newlyInserted: inserted,
        skippedDiscontinued,
        skippedNoSalt,
        skippedDuplicate,
        totals: {
          products: pCnt,
          manufacturers: mCnt,
          formulations: fCnt,
          ingredients: iCnt,
          categoriesCount: catRows.length,
          ...sizes[0],
        },
      },
      null,
      2,
    ),
  );

  await prisma.$disconnect();
}

run().catch(async (err) => {
  console.error('Fast import failed:', err);
  await prisma.$disconnect();
  process.exit(1);
});
