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
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
