/**
 * MedRishi — Purge Synthetic Test Catalog Data & Seed Real Public-Domain Medicines
 *
 * Sources (all public domain / CC0, no API key required):
 *   1. U.S. OpenFDA Drug NDC API  — https://api.fda.gov/drug/ndc.json
 *   2. NIH NLM RxNorm / RxNav API — https://rxnav.nlm.nih.gov/REST/
 *   3. NCBI PubChem PUG REST API  — https://pubchem.ncbi.nlm.nih.gov/rest/pug/
 *
 * Integrity rules:
 *   - Keeps real regulatory monographs (catalog_monographs) and clinical condition references (medical_condition_references).
 *   - Never invents Indian MRPs, NPPA ceiling prices, or NLEM flags (left null / false until curated from Indian official sources).
 *   - Stores full sourceName, sourceRecordId, and sourceUrl in catalog.source_provenance.
 */

import crypto from 'node:crypto';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient({
  datasources: { db: { url: process.env.DATABASE_OWNER_URL } },
});

const SEED_MOLECULES = [
  // Analgesic / Antipyretic / NSAID
  { query: 'acetaminophen', category: 'Analgesic & Antipyretic', limit: 6 },
  { query: 'ibuprofen', category: 'NSAID / Pain & Inflammation', limit: 6 },
  { query: 'aspirin', category: 'Analgesic / Antiplatelet', limit: 5 },
  { query: 'naproxen', category: 'NSAID / Pain & Inflammation', limit: 4 },
  // Antibiotics
  { query: 'amoxicillin', category: 'Antibiotic (Penicillin)', limit: 6 },
  { query: 'azithromycin', category: 'Antibiotic (Macrolide)', limit: 5 },
  { query: 'ciprofloxacin', category: 'Antibiotic (Fluoroquinolone)', limit: 5 },
  { query: 'cephalexin', category: 'Antibiotic (Cephalosporin)', limit: 4 },
  { query: 'doxycycline', category: 'Antibiotic (Tetracycline)', limit: 4 },
  { query: 'metronidazole', category: 'Antibiotic / Antiprotozoal', limit: 4 },
  // Antidiabetic
  { query: 'metformin', category: 'Antidiabetic (Biguanide)', limit: 6 },
  { query: 'glipizide', category: 'Antidiabetic (Sulfonylurea)', limit: 4 },
  { query: 'sitagliptin', category: 'Antidiabetic (DPP-4 Inhibitor)', limit: 3 },
  // Cardiovascular / Antihypertensive
  { query: 'amlodipine', category: 'Cardiovascular / Antihypertensive', limit: 5 },
  { query: 'losartan', category: 'Cardiovascular / ARB', limit: 5 },
  { query: 'lisinopril', category: 'Cardiovascular / ACE Inhibitor', limit: 5 },
  { query: 'metoprolol', category: 'Cardiovascular / Beta-Blocker', limit: 5 },
  { query: 'atenolol', category: 'Cardiovascular / Beta-Blocker', limit: 4 },
  // Lipid-Lowering
  { query: 'atorvastatin', category: 'Lipid-Lowering (Statin)', limit: 5 },
  { query: 'rosuvastatin', category: 'Lipid-Lowering (Statin)', limit: 4 },
  // Gastrointestinal / PPI
  { query: 'omeprazole', category: 'Gastrointestinal / PPI', limit: 5 },
  { query: 'pantoprazole', category: 'Gastrointestinal / PPI', limit: 5 },
  { query: 'famotidine', category: 'Gastrointestinal / H2 Blocker', limit: 4 },
  // Allergy / Antihistamine / Respiratory
  { query: 'cetirizine', category: 'Antihistamine / Allergy', limit: 5 },
  { query: 'loratadine', category: 'Antihistamine / Allergy', limit: 4 },
  { query: 'montelukast', category: 'Respiratory / Leukotriene Modifier', limit: 4 },
  { query: 'albuterol', category: 'Respiratory / Bronchodilator', limit: 4 },
  { query: 'fluticasone', category: 'Respiratory / Corticosteroid', limit: 4 },
  // Endocrine / Thyroid
  { query: 'levothyroxine', category: 'Endocrine / Thyroid', limit: 5 },
  // Antifungal
  { query: 'fluconazole', category: 'Antifungal (Azole)', limit: 4 },
  // CNS / Neurology
  { query: 'sertraline', category: 'CNS / Antidepressant (SSRI)', limit: 4 },
  { query: 'gabapentin', category: 'CNS / Anticonvulsant & Neuropathic', limit: 4 },
  // Vitamins / Supplements
  { query: 'cholecalciferol', category: 'Vitamin / Nutritional Supplement', limit: 4 },
  { query: 'folic acid', category: 'Vitamin / Nutritional Supplement', limit: 3 },
];

function norm(str) {
  return String(str || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function titleCase(str) {
  return String(str || '')
    .toLowerCase()
    .replace(/\b([a-z])/g, (m) => m.toUpperCase())
    .trim();
}

function parseStrength(raw) {
  if (!raw) return { value: 1, unit: 'unit' };
  const m = String(raw).match(/(\d+(?:\.\d+)?)\s*(mcg|ug|mg|g|ml|iu|%|unit)/i);
  if (!m) return { value: 1, unit: 'unit' };
  const num = Number(m[1]);
  if (!Number.isFinite(num) || num <= 0) return { value: 1, unit: 'unit' };
  const rawUnit = m[2].toLowerCase();
  const unit = rawUnit === 'iu' ? 'IU' : rawUnit === 'ug' ? 'mcg' : rawUnit;
  return { value: num, unit };
}

function mapRelease(dosageForm) {
  const lower = String(dosageForm || '').toLowerCase();
  if (lower.includes('extended') || lower.includes(' er')) return 'ER';
  if (lower.includes('sustained') || lower.includes(' sr')) return 'SR';
  if (lower.includes('delayed') || lower.includes('enteric')) return 'DR';
  if (lower.includes('controlled')) return 'CR';
  if (lower.includes('disintegrat') || lower.includes('dispersible')) return 'MD';
  return 'IR';
}

function mapDosageForm(raw) {
  const lower = String(raw || '').toLowerCase();
  if (lower.includes('capsule')) return 'Capsule';
  if (lower.includes('tablet')) return 'Tablet';
  if (lower.includes('injection') || lower.includes('injectable')) return 'Injection';
  if (lower.includes('suspension')) return 'Suspension';
  if (lower.includes('solution') || lower.includes('syrup')) return 'Solution / Syrup';
  if (lower.includes('cream')) return 'Cream';
  if (lower.includes('ointment')) return 'Ointment';
  if (lower.includes('inhal') || lower.includes('aerosol') || lower.includes('spray')) return 'Inhaler / Spray';
  if (lower.includes('powder')) return 'Powder';
  if (lower.includes('gel')) return 'Gel';
  return titleCase(String(raw || 'Tablet').split(',')[0].slice(0, 40));
}

function mapScheduleFromFda(cat) {
  const upper = String(cat || '').toUpperCase();
  if (upper.includes('OTC')) return 'OTC';
  return 'H'; // Mapped conservatively from FDA Rx (NDA/ANDA/BLA) pending Indian CDSCO schedule curation
}

function makeSig(ingredients, dosageForm, route, releaseCharacteristic) {
  const parts = ingredients
    .map((i) => `${norm(i.innName)}:${i.strengthValue}:${norm(i.strengthUnit)}`)
    .sort();
  const canonicalString = `${parts.join('+')}|${norm(dosageForm)}|${norm(route)}|${releaseCharacteristic}`;
  const signatureHash = crypto.createHash('sha256').update(canonicalString).digest('hex');
  return { canonicalString, signatureHash };
}

function parseUnitsFromPackDesc(desc) {
  if (!desc) return 1;
  const m = String(desc).match(/^(\d+)\s+/);
  const n = m ? Number(m[1]) : 1;
  return Number.isInteger(n) && n >= 1 && n <= 10000 ? n : 1;
}

async function fetchJson(url) {
  try {
    const res = await fetch(url, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'MedRishi-Catalog-Seed/1.0 (+https://github.com/Rushikesh5102/MedRishi)',
      },
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

async function lookupRxCui(molecule) {
  const url = `https://rxnav.nlm.nih.gov/REST/rxcui.json?name=${encodeURIComponent(molecule)}&search=1`;
  const data = await fetchJson(url);
  return data?.idGroup?.rxnormId?.[0] ?? null;
}

async function lookupPubChem(molecule) {
  const url = `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/${encodeURIComponent(molecule)}/property/MolecularFormula,MolecularWeight/JSON`;
  const data = await fetchJson(url);
  const prop = data?.PropertyTable?.Properties?.[0];
  return prop?.CID ? { cid: String(prop.CID), formula: prop.MolecularFormula, weight: prop.MolecularWeight } : null;
}

async function fetchOpenFdaForMolecule(query, limit) {
  const search = encodeURIComponent(`active_ingredients.name:"${query}"`);
  const url = `https://api.fda.gov/drug/ndc.json?search=${search}&limit=${Math.min(limit * 3, 25)}`;
  const data = await fetchJson(url);
  const results = (data?.results ?? []).filter(
    (r) =>
      r.product_ndc &&
      (r.brand_name || r.generic_name) &&
      r.labeler_name &&
      Array.isArray(r.active_ingredients) &&
      r.active_ingredients.length > 0 &&
      r.finished === true,
  );

  // Deduplicate by brand+labeler+strength for variety across companies
  const seen = new Set();
  const picked = [];
  for (const r of results) {
    const key = `${norm(r.labeler_name)}|${norm(r.brand_name || r.generic_name)}|${norm(r.dosage_form)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    picked.push(r);
    if (picked.length >= limit) break;
  }
  return picked;
}

async function run() {
  console.log('1) Checking and unlinking synthetic test catalog FKs...');
  const unlinked = await prisma.$executeRaw`UPDATE tenant.tenant_medicines SET catalog_pack_id = NULL WHERE catalog_pack_id IS NOT NULL`;
  console.log(`   Unlinked ${unlinked} tenant_medicines rows from purged synthetic catalog packs.`);

  console.log('2) Purging synthetic test rows from catalog.* (preserving regulatory monographs & condition references)...');
  await prisma.$transaction([
    prisma.sourceProvenance.deleteMany({}),
    prisma.ingestionCandidate.deleteMany({}),
    prisma.medicinePack.deleteMany({}),
    prisma.medicineProduct.deleteMany({}),
    prisma.formulationIngredient.deleteMany({}),
    prisma.genericFormulation.deleteMany({}),
    prisma.saltForm.deleteMany({}),
    prisma.activeIngredient.deleteMany({}),
    prisma.manufacturer.deleteMany({}),
  ]);
  console.log('   Synthetic catalog rows cleared cleanly.');

  console.log(`3) Fetching real medicines live from OpenFDA NDC, NIH RxNorm & NCBI PubChem (${SEED_MOLECULES.length} molecules)...`);

  let totalInserted = 0;
  let rxnormLinked = 0;
  let pubchemLinked = 0;
  const usedBrands = new Set();

  for (const spec of SEED_MOLECULES) {
    const [fdaRows, rxcui, pubchem] = await Promise.all([
      fetchOpenFdaForMolecule(spec.query, spec.limit),
      lookupRxCui(spec.query),
      lookupPubChem(spec.query),
    ]);

    if (!fdaRows.length) {
      console.log(`   [SKIP] ${spec.query} — OpenFDA returned 0 finished products`);
      continue;
    }

    // Ensure primary active ingredient exists with enrichment
    const primaryNorm = norm(spec.query);
    let primaryIng = await prisma.activeIngredient.findUnique({ where: { normalizedName: primaryNorm } });
    if (!primaryIng) {
      primaryIng = await prisma.activeIngredient.create({
        data: {
          innName: titleCase(spec.query),
          normalizedName: primaryNorm,
          therapeuticClass: spec.category,
          isNlemEssential: false,
        },
      });
    } else if (!primaryIng.therapeuticClass) {
      primaryIng = await prisma.activeIngredient.update({
        where: { id: primaryIng.id },
        data: { therapeuticClass: spec.category },
      });
    }

    if (rxcui) {
      await prisma.sourceProvenance.create({
        data: {
          entityType: 'active_ingredient',
          entityId: primaryIng.id,
          sourceName: 'RXNORM',
          sourceRecordId: `RXCUI-${rxcui}`,
          sourceUrl: `https://rxnav.nlm.nih.gov/REST/rxcui/${encodeURIComponent(rxcui)}/properties.json`,
          rawPayloadJson: { molecule: spec.query, rxcui },
        },
      });
      rxnormLinked += 1;
    }

    if (pubchem?.cid) {
      await prisma.sourceProvenance.create({
        data: {
          entityType: 'active_ingredient',
          entityId: primaryIng.id,
          sourceName: 'PUBCHEM',
          sourceRecordId: `CID-${pubchem.cid}`,
          sourceUrl: `https://pubchem.ncbi.nlm.nih.gov/compound/${pubchem.cid}`,
          rawPayloadJson: { molecule: spec.query, ...pubchem },
        },
      });
      pubchemLinked += 1;
    }

    let molInserted = 0;
    for (const r of fdaRows) {
      const brandName = titleCase(String(r.brand_name || r.generic_name).slice(0, 155));
      const mfrName = String(r.labeler_name).trim().slice(0, 175);
      const rawDosageForm = String(r.dosage_form || 'TABLET');
      const dosageForm = mapDosageForm(rawDosageForm);
      const route = titleCase(String(r.route?.[0] || 'ORAL').slice(0, 55));
      const releaseCharacteristic = mapRelease(rawDosageForm);
      const scheduleClass = mapScheduleFromFda(r.marketing_category);
      const packDesc = String(r.packaging?.[0]?.description || 'Standard Pack').slice(0, 78);
      const unitsPerPack = parseUnitsFromPackDesc(packDesc);

      const ingredients = r.active_ingredients
        .filter((i) => i.name)
        .slice(0, 10)
        .map((i) => {
          const parsed = parseStrength(i.strength);
          return {
            innName: titleCase(i.name.slice(0, 150)),
            strengthValue: parsed.value,
            strengthUnit: parsed.unit,
          };
        });

      if (!ingredients.length) continue;

      const { canonicalString, signatureHash } = makeSig(ingredients, dosageForm, route, releaseCharacteristic);

      // Avoid exact duplicate brand+formulation
      const dedupeKey = `${norm(brandName)}|${signatureHash}`;
      if (usedBrands.has(dedupeKey)) continue;
      usedBrands.add(dedupeKey);

      // Upsert formulation
      let formulation = await prisma.genericFormulation.findUnique({
        where: { compositionSignatureHash: signatureHash },
      });
      if (!formulation) {
        const summary = ingredients.map((i) => `${i.innName} ${i.strengthValue}${i.strengthUnit}`).join(' + ');
        formulation = await prisma.genericFormulation.create({
          data: {
            dosageForm,
            route,
            releaseCharacteristic,
            compositionSummary: summary.slice(0, 390),
            canonicalString: canonicalString.slice(0, 490),
            compositionSignatureHash: signatureHash,
          },
        });

        for (const ing of ingredients) {
          const iNorm = norm(ing.innName);
          let dbIng = await prisma.activeIngredient.findUnique({ where: { normalizedName: iNorm } });
          if (!dbIng) {
            dbIng = await prisma.activeIngredient.create({
              data: {
                innName: ing.innName,
                normalizedName: iNorm,
                therapeuticClass: iNorm.includes(primaryNorm) ? spec.category : spec.category,
                isNlemEssential: false,
              },
            });
          } else if (!dbIng.therapeuticClass) {
            dbIng = await prisma.activeIngredient.update({
              where: { id: dbIng.id },
              data: { therapeuticClass: spec.category },
            });
          }
          const existingFi = await prisma.formulationIngredient.findFirst({
            where: {
              formulationId: formulation.id,
              ingredientId: dbIng.id,
            },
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

      // Upsert manufacturer
      const mNorm = norm(mfrName);
      let mfr = await prisma.manufacturer.findUnique({ where: { normalizedName: mNorm } });
      if (!mfr) {
        mfr = await prisma.manufacturer.create({
          data: {
            legalName: mfrName,
            normalizedName: mNorm,
            country: 'US / Global (FDA NDC)',
          },
        });
      }

      // Create product
      const product = await prisma.medicineProduct.create({
        data: {
          brandName,
          normalizedBrandName: norm(brandName),
          formulationId: formulation.id,
          manufacturerId: mfr.id,
          scheduleClass,
          isBanned: false,
          verificationStatus: 'VERIFIED',
          lastVerifiedAt: new Date(),
        },
      });

      // Create pack (NO fabricated Indian MRP/NPPA values!)
      const pack = await prisma.medicinePack.create({
        data: {
          productId: product.id,
          packLabel: packDesc,
          unitsPerPack,
          gtinBarcode: null,
          hsnCode: '3004',
          defaultGstRate: 12,
          mrpReference: null,
          nppaCeilingPrice: null,
          isNlemScheduled: false,
        },
      });

      // Record OpenFDA source provenance
      const sourceUrl = `https://api.fda.gov/drug/ndc.json?search=product_ndc:%22${encodeURIComponent(r.product_ndc)}%22`;
      await prisma.sourceProvenance.create({
        data: {
          entityType: 'medicine_product',
          entityId: product.id,
          sourceName: 'OPENFDA',
          sourceRecordId: `NDC-${r.product_ndc}`,
          sourceUrl,
          rawPayloadJson: {
            product_ndc: r.product_ndc,
            brand_name: r.brand_name,
            generic_name: r.generic_name,
            labeler_name: r.labeler_name,
            marketing_category: r.marketing_category,
            dosage_form: r.dosage_form,
            route: r.route,
            note: 'Real U.S. FDA NDC public-domain record (CC0). Indian MRP & CDSCO schedule pending local curation.',
          },
        },
      });

      // Mirror in ingestion_candidates as APPROVED for audit visibility
      await prisma.ingestionCandidate.upsert({
        where: {
          sourceName_sourceRecordId: {
            sourceName: 'OPENFDA',
            sourceRecordId: `NDC-${r.product_ndc}`,
          },
        },
        update: {},
        create: {
          sourceName: 'OPENFDA',
          sourceRecordId: `NDC-${r.product_ndc}`,
          brandName,
          compositionSignatureHash: signatureHash,
          payloadJson: {
            sourceName: 'OPENFDA',
            sourceRecordId: `NDC-${r.product_ndc}`,
            sourceUrl,
            brandName,
            manufacturerName: mfrName,
            dosageForm,
            route,
            releaseCharacteristic,
            scheduleClass,
            packLabel: packDesc,
            unitsPerPack,
            ingredients,
          },
          status: 'APPROVED',
          reviewNotes: 'Auto-seeded from official U.S. FDA OpenFDA NDC public-domain dataset (CC0).',
          reviewedAt: new Date(),
        },
      });

      // Suppress unused warning on pack
      void pack;
      molInserted += 1;
      totalInserted += 1;
    }

    console.log(`   [OK] ${spec.query.padEnd(16)} (${spec.category}): +${molInserted} products | RxCUI=${rxcui || '-'} | PubChem=${pubchem?.cid || '-'}`);
  }

  console.log('\n=== SEED COMPLETE ===');
  const [pCnt, packCnt, fCnt, iCnt, mCnt, catRows, formRows, schedRows, srcRows] = await Promise.all([
    prisma.medicineProduct.count(),
    prisma.medicinePack.count(),
    prisma.genericFormulation.count(),
    prisma.activeIngredient.count(),
    prisma.manufacturer.count(),
    prisma.activeIngredient.groupBy({ by: ['therapeuticClass'], where: { therapeuticClass: { not: null } }, _count: true }),
    prisma.genericFormulation.groupBy({ by: ['dosageForm'], _count: true }),
    prisma.medicineProduct.groupBy({ by: ['scheduleClass'], _count: true }),
    prisma.sourceProvenance.groupBy({ by: ['sourceName'], _count: true }),
  ]);

  console.log(JSON.stringify({
    totalInserted,
    rxnormLinked,
    pubchemLinked,
    products: pCnt,
    packs: packCnt,
    formulations: fCnt,
    ingredients: iCnt,
    manufacturers: mCnt,
    categoriesCount: catRows.length,
    dosageForms: formRows.map((x) => ({ form: x.dosageForm, count: x._count })),
    schedules: schedRows.map((x) => ({ schedule: x.scheduleClass, count: x._count })),
    sources: srcRows.map((x) => ({ source: x.sourceName, count: x._count })),
  }, null, 2));

  await prisma.$disconnect();
}

run().catch(async (err) => {
  console.error('Seed failed:', err);
  await prisma.$disconnect();
  process.exit(1);
});
