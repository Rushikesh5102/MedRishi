import { config as loadDotenv } from 'dotenv';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as argon2 from 'argon2';
import { PrismaClient } from '@prisma/client';
import {
  DEFAULT_CHART_OF_ACCOUNTS,
  DEFAULT_PHARMACY_ROLES,
  PERMISSION_CATALOG,
  generateUuidV7,
} from '@medrishi/shared';

const __dirname = dirname(fileURLToPath(import.meta.url));
loadDotenv({ path: resolve(__dirname, '../../../.env') });

async function main() {
  const ownerUrl = process.env.DATABASE_OWNER_URL;
  if (!ownerUrl) {
    throw new Error('DATABASE_OWNER_URL is required to seed database');
  }

  const prisma = new PrismaClient({ datasources: { db: { url: ownerUrl } } });

  try {
    for (const perm of PERMISSION_CATALOG) {
      await prisma.permission.upsert({
        where: { key: perm.key },
        update: { module: perm.module, description: perm.description },
        create: { key: perm.key, module: perm.module, description: perm.description },
      });
    }
    console.log(`Seeded ${PERMISSION_CATALOG.length} canonical RBAC permissions.`);

    const platformCount = await prisma.platformUser.count();
    if (platformCount === 0) {
      const adminEmail = process.env.SEED_PLATFORM_ADMIN_EMAIL ?? 'platform-admin@medrishi.local';
      const adminPass = process.env.SEED_PLATFORM_ADMIN_PASSWORD ?? 'MedRishi@Platform2026!';
      const passwordHash = await argon2.hash(adminPass, {
        type: argon2.argon2id,
        memoryCost: 65536,
        timeCost: 3,
      });

      await prisma.platformUser.create({
        data: {
          id: generateUuidV7(),
          email: adminEmail,
          fullName: 'MedRishi Platform Lead',
          passwordHash,
          role: 'SUPER_ADMIN',
          status: 'ACTIVE',
        },
      });
      console.log(`Seeded initial Platform Super Admin: ${adminEmail}`);
    }

    const orgCount = await prisma.organization.count();
    if (orgCount === 0) {
      const orgId = generateUuidV7();
      const branchId = generateUuidV7();
      const ownerId = generateUuidV7();
      const ownerPasswordHash = await argon2.hash(
        process.env.SEED_PHARMACY_OWNER_PASSWORD ?? 'MedRishi@Pharmacy2026!',
        { type: argon2.argon2id, memoryCost: 65536, timeCost: 3 },
      );

      await prisma.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT set_config('app.current_organization_id', ${orgId}, true)`;

        await tx.organization.create({
          data: {
            id: orgId,
            name: 'Arogya Seva Pharmacy',
            legalEntityName: 'Arogya Seva Healthcare Pvt Ltd',
            slug: 'arogya-seva-pharmacy',
            pan: 'AAACA1234B',
            status: 'ACTIVE',
            planCode: 'GROWTH',
            gstAatoTier: 'BELOW_5CR',
            subscriptionStatus: 'ACTIVE',
          },
        });

        await tx.branch.create({
          data: {
            id: branchId,
            organizationId: orgId,
            code: 'MAIN01',
            name: 'Main Flagship Branch - Pune',
            gstin: '27AAACA1234B1Z5',
            stateCode: '27',
            city: 'Pune',
            addressLine1: '14 FC Road, Shivajinagar',
            pincode: '411004',
            isActive: true,
          },
        });

        await tx.branchLicense.createMany({
          data: [
            {
              id: generateUuidV7(),
              organizationId: orgId,
              branchId,
              formType: 'FORM_20',
              licenseNumber: 'MH-PZ1-20-100421',
              validFrom: new Date('2025-01-01'),
              validUntil: new Date('2030-12-31'),
            },
            {
              id: generateUuidV7(),
              organizationId: orgId,
              branchId,
              formType: 'FORM_21',
              licenseNumber: 'MH-PZ1-21-100422',
              validFrom: new Date('2025-01-01'),
              validUntil: new Date('2030-12-31'),
            },
          ],
        });

        await tx.posTerminal.create({
          data: {
            id: generateUuidV7(),
            organizationId: orgId,
            branchId,
            terminalCode: 'T01',
            name: 'Main Counter Terminal 1',
            isActive: true,
          },
        });

        let ownerRoleId = '';
        for (const roleDef of DEFAULT_PHARMACY_ROLES) {
          const roleId = generateUuidV7();
          if (roleDef.code === 'OWNER') ownerRoleId = roleId;
          await tx.role.create({
            data: {
              id: roleId,
              organizationId: orgId,
              code: roleDef.code,
              name: roleDef.name,
              description: roleDef.description,
              isSystem: true,
            },
          });
          await tx.rolePermission.createMany({
            data: roleDef.permissions.map((permKey) => ({
              id: generateUuidV7(),
              organizationId: orgId,
              roleId,
              permissionKey: permKey,
            })),
          });
        }

        await tx.accountingAccount.createMany({
          data: DEFAULT_CHART_OF_ACCOUNTS.map((a) => ({
            id: generateUuidV7(),
            organizationId: orgId,
            code: a.code,
            name: a.name,
            accountType: a.accountType,
            isSystem: true,
          })),
        });

        await tx.tenantUser.create({
          data: {
            id: ownerId,
            organizationId: orgId,
            email: process.env.SEED_PHARMACY_OWNER_EMAIL ?? 'owner@arogyaseva.local',
            fullName: 'Dr. Aarav Deshmukh',
            passwordHash: ownerPasswordHash,
            status: 'ACTIVE',
            branchAccessScope: 'ALL_BRANCHES',
            pharmacistRegNo: 'MH-PCI-44821',
            statePharmacyCouncil: 'Maharashtra State Pharmacy Council',
          },
        });

        await tx.userBranchRole.create({
          data: {
            id: generateUuidV7(),
            organizationId: orgId,
            userId: ownerId,
            roleId: ownerRoleId,
            branchId: null,
          },
        });
      });
      console.log('Seeded initial Pharmacy Organization (arogya-seva-pharmacy) with licences, terminal, roles, and COA.');
    } else {
      // Ensure existing organizations have baseline Chart of Accounts if seeded in Phase 2
      const orgs = await prisma.organization.findMany({ select: { id: true } });
      for (const org of orgs) {
        await prisma.$transaction(async (tx) => {
          await tx.$executeRaw`SELECT set_config('app.current_organization_id', ${org.id}, true)`;
          const count = await tx.accountingAccount.count({ where: { organizationId: org.id } });
          if (count === 0) {
            await tx.accountingAccount.createMany({
              data: DEFAULT_CHART_OF_ACCOUNTS.map((a) => ({
                id: generateUuidV7(),
                organizationId: org.id,
                code: a.code,
                name: a.name,
                accountType: a.accountType,
                isSystem: true,
              })),
            });
          }
        });
      }
      console.log('Verified Chart of Accounts for existing organizations.');
    }

    // Seed verified educational Medical Condition References & Regulatory Monographs
    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.current_catalog_curation', 'PLATFORM', true)`;

      const conditions = [
        {
          slug: 'type-2-diabetes-mellitus',
          name: 'Type 2 Diabetes Mellitus',
          icd10Code: 'E11',
          category: 'Endocrinology',
          summary:
            'A chronic metabolic condition characterized by insulin resistance and elevated blood glucose levels. Management involves medical nutrition therapy, physical activity, glycemic monitoring, and physician-prescribed pharmacotherapy.',
          typesJson: ['Insulin-resistant Type 2 Diabetes', 'Prediabetes (Impaired Fasting Glucose / IGT)', 'Maturity-Onset Diabetes of the Young (MODY)'],
          medicineCategoriesJson: [
            'Biguanides (e.g., Metformin — commonly prescribed first-line class)',
            'Sulfonylureas (e.g., Glimepiride, Gliclazide)',
            'DPP-4 Inhibitors (e.g., Sitagliptin, Vildagliptin, Teneligliptin)',
            'SGLT2 Inhibitors (e.g., Dapagliflozin, Empagliflozin)',
            'Insulin Analogs (when prescribed by a physician)',
          ],
          guidelinesSummary:
            'ICMR Guidelines for Management of Type 2 Diabetes & RSSDI Clinical Practice Recommendations emphasize HbA1c targets individualized by age/comorbidities, renal function monitoring (eGFR) prior to Metformin/SGLT2i dispensing, and structured patient counselling on hypoglycemia signs.',
          safetyWarningsJson: [
            'Educational reference only: Do not initiate or alter antidiabetic therapy without a registered medical practitioner prescription.',
            'Monitor for lactic acidosis risk with Biguanides in severe renal impairment (eGFR < 30 mL/min).',
            'Counsel patients on hypoglycemia symptoms when dispensing Sulfonylureas or Insulin.',
          ],
          clinicalResourcesJson: [
            { title: 'ICMR Diabetes Guidelines', url: 'https://main.icmr.nic.in' },
            { title: 'NLEM 2022 Essential Medicines', url: 'https://cdsco.gov.in' },
          ],
          sourceReference: 'ICMR / RSSDI Clinical Practice Guidelines (India)',
        },
        {
          slug: 'essential-hypertension',
          name: 'Essential (Primary) Hypertension',
          icd10Code: 'I10',
          category: 'Cardiology',
          summary:
            'Persistently elevated systemic arterial blood pressure (>= 140/90 mmHg on repeated clinical measurements) without an identifiable secondary cause.',
          typesJson: ['Stage 1 Hypertension', 'Stage 2 Hypertension', 'Isolated Systolic Hypertension'],
          medicineCategoriesJson: [
            'Angiotensin Receptor Blockers (ARBs, e.g., Telmisartan, Losartan)',
            'Calcium Channel Blockers (CCBs, e.g., Amlodipine, Cilnidipine)',
            'ACE Inhibitors (e.g., Ramipril, Enalapril)',
            'Thiazide-like Diuretics (e.g., Chlorthalidone, Hydrochlorothiazide)',
            'Beta-Blockers (e.g., Metoprolol, Bisoprolol — for specific indications)',
          ],
          guidelinesSummary:
            'Indian Guidelines on Hypertension (IGH-IV) & Standard Treatment Workflows recommend lifestyle sodium reduction alongside single or fixed-dose combination antihypertensives prescribed by a physician.',
          safetyWarningsJson: [
            'Educational reference only: Antihypertensive medicines are Schedule H prescription drugs in India.',
            'ACE Inhibitors and ARBs are contraindicated during pregnancy.',
            'Do not abruptly discontinue Beta-Blockers due to rebound hypertension/angina risk.',
          ],
          clinicalResourcesJson: [
            { title: 'ICMR Standard Treatment Workflows', url: 'https://stw.icmr.org.in' },
          ],
          sourceReference: 'ICMR Standard Treatment Workflow / IGH-IV',
        },
        {
          slug: 'acute-gastroenteritis',
          name: 'Acute Gastroenteritis & Dehydration',
          icd10Code: 'A09',
          category: 'Gastroenterology',
          summary:
            'Acute inflammation of the gastrointestinal tract presenting with loose stools, nausea, vomiting, or abdominal cramps, most commonly viral or bacterial.',
          typesJson: ['Acute Watery Diarrhea', 'Invasive / Dysenteric Diarrhea', 'Viral Gastroenteritis'],
          medicineCategoriesJson: [
            'WHO Reduced-Osmolarity Oral Rehydration Salts (ORS)',
            'Zinc Supplementation (pediatric supportive care)',
            'Antimicrobials / Antiprotozoals (strictly when prescribed after clinical evaluation)',
          ],
          guidelinesSummary:
            'Primary management focuses on prompt oral rehydration therapy (ORS) and zinc in pediatric cases. Routine empiric antibiotics are discouraged for uncomplicated watery diarrhea.',
          safetyWarningsJson: [
            'Seek immediate medical care for bloody stools, high fever, persistent vomiting, or signs of severe dehydration.',
            'Antimotility agents (e.g., Loperamide) should not be used in children or dysentery without medical advice.',
          ],
          clinicalResourcesJson: [
            { title: 'WHO / IAP Diarrhea Management Reference', url: 'https://www.who.int' },
          ],
          sourceReference: 'WHO / Ministry of Health & Family Welfare STG',
        },
        {
          slug: 'bronchial-asthma',
          name: 'Bronchial Asthma',
          icd10Code: 'J45',
          category: 'Pulmonology',
          summary:
            'A chronic inflammatory airway disorder causing reversible bronchospasm, wheezing, breathlessness, chest tightness, and cough.',
          typesJson: ['Intermittent Asthma', 'Persistent Asthma', 'Exercise-Induced Bronchospasm'],
          medicineCategoriesJson: [
            'Inhaled Corticosteroids (ICS, e.g., Budesonide, Fluticasone)',
            'Short-Acting Beta2-Agonists (SABA relievers, e.g., Salbutamol)',
            'ICS-Formoterol Combination Inhalers (MART / controller therapy)',
            'Leukotriene Receptor Antagonists (e.g., Montelukast)',
          ],
          guidelinesSummary:
            'GINA & Indian Chest Society guidelines emphasize inhaled corticosteroid-based controller therapy over SABA-only reliance, plus spacer technique counseling.',
          safetyWarningsJson: [
            'Pharmacists should verify MDI/DPI inhaler technique and spacer compatibility during dispensing.',
            'Acute severe breathlessness or cyanosis requires emergency medical evaluation.',
          ],
          clinicalResourcesJson: [
            { title: 'ICMR Respiratory STW', url: 'https://stw.icmr.org.in' },
          ],
          sourceReference: 'Indian Chest Society / GINA Reference Summary',
        },
      ];

      for (const c of conditions) {
        await tx.medicalConditionReference.upsert({
          where: { slug: c.slug },
          update: {
            name: c.name,
            icd10Code: c.icd10Code,
            category: c.category,
            summary: c.summary,
            typesJson: c.typesJson,
            medicineCategoriesJson: c.medicineCategoriesJson,
            guidelinesSummary: c.guidelinesSummary,
            safetyWarningsJson: c.safetyWarningsJson,
            clinicalResourcesJson: c.clinicalResourcesJson,
            isVerified: true,
            sourceReference: c.sourceReference,
          },
          create: {
            id: generateUuidV7(),
            slug: c.slug,
            name: c.name,
            icd10Code: c.icd10Code,
            category: c.category,
            summary: c.summary,
            typesJson: c.typesJson,
            medicineCategoriesJson: c.medicineCategoriesJson,
            guidelinesSummary: c.guidelinesSummary,
            safetyWarningsJson: c.safetyWarningsJson,
            clinicalResourcesJson: c.clinicalResourcesJson,
            isVerified: true,
            sourceReference: c.sourceReference,
          },
        });
      }

      const monographs = [
        {
          entityType: 'REGULATORY_NOTICE',
          title: 'CDSCO Schedule H1 Dispensing & Register Compliance',
          content:
            'Under Drugs Rules 1945 (Rule 65), Schedule H1 medicines (including 3rd/4th generation antibiotics, anti-TB drugs, and certain habit-forming medicines) require a valid registered medical practitioner prescription, red Rx box warning, and mandatory entry in a separate Schedule H1 register retained for 3 years.',
          sourceName: 'CDSCO / Drugs Rules 1945',
          sourceUrl: 'https://cdsco.gov.in',
        },
        {
          entityType: 'REGULATORY_NOTICE',
          title: 'NPPA DPCO 2013 Ceiling Price & MRP Cap Enforcement',
          content:
            'Scheduled formulations under NLEM 2022 are governed by NPPA ceiling prices under DPCO 2013. Retail billing must never exceed printed MRP or notified NPPA ceiling price plus applicable GST.',
          sourceName: 'NPPA / DPCO 2013',
          sourceUrl: 'https://www.nppaindia.nic.in',
        },
        {
          entityType: 'REGULATORY_NOTICE',
          title: 'Pharmacy Practice Regulations 2015 Reg. 4.3 Non-Substitution',
          content:
            'A registered pharmacist must dispense the exact prescribed brand/formulation unless authorized by the prescriber or applicable statutory provisions. Therapeutic alternatives shown in intelligence tools are informational only and never authorize silent substitution.',
          sourceName: 'PCI Pharmacy Practice Regulations 2015',
          sourceUrl: 'https://www.pci.nic.in',
        },
      ];

      for (const m of monographs) {
        await tx.catalogMonograph.upsert({
          where: { entityType_title: { entityType: m.entityType, title: m.title } },
          update: {
            content: m.content,
            sourceName: m.sourceName,
            sourceUrl: m.sourceUrl,
          },
          create: {
            id: generateUuidV7(),
            entityType: m.entityType,
            title: m.title,
            content: m.content,
            sourceName: m.sourceName,
            sourceUrl: m.sourceUrl,
          },
        });
      }
      console.log(`Seeded ${conditions.length} verified medical condition references and ${monographs.length} regulatory monographs.`);
    });
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
