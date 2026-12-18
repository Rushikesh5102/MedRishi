import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { generateUuidV7, normalizeInnName } from '@medrishi/shared';
import type { PrescriptionSafetyWarning, TenantSessionProfile } from '@medrishi/types';
import type { CreatePrescriptionInput, VerifyPrescriptionInput } from '@medrishi/validation';
import { PrismaService } from '../prisma/prisma.module.js';
import { AuditService } from '../audit/audit.module.js';
import type { RequestMeta } from '../platform/platform-auth.service.js';

@Injectable()
export class PrescriptionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async createPrescription(
    profile: TenantSessionProfile,
    branchId: string,
    input: CreatePrescriptionInput,
    meta: RequestMeta,
  ) {
    return this.prisma.withTenant(profile.organizationId, async (tx) => {
      const warnings: PrescriptionSafetyWarning[] = [];

      // 1. Check customer recorded allergies if customerId provided
      let allergies: string[] = [];
      if (input.customerId) {
        const cust = await tx.customer.findFirst({
          where: { id: input.customerId, organizationId: profile.organizationId },
        });
        if (cust && Array.isArray(cust.allergiesJson)) {
          allergies = (cust.allergiesJson as string[]).map((a) => normalizeInnName(String(a)));
        }
      }

      // 2. Load referenced tenant medicines for schedule & composition checks
      const medIds = input.items
        .map((i) => i.tenantMedicineId)
        .filter((id): id is string => Boolean(id));
      const meds = medIds.length
        ? await tx.tenantMedicine.findMany({
            where: { organizationId: profile.organizationId, id: { in: medIds } },
          })
        : [];
      const medMap = new Map(meds.map((m) => [m.id, m]));

      const seenIngredients = new Map<string, string>();

      for (const item of input.items) {
        if (item.isIllegible) {
          warnings.push({
            severity: 'HIGH',
            code: 'ILLEGIBLE_FIELD',
            message: `Illegible prescription entry "${item.rawText}" — pharmacist must verify directly with prescriber before dispensing.`,
          });
        }

        const med = item.tenantMedicineId ? medMap.get(item.tenantMedicineId) : undefined;
        const ingredientText = normalizeInnName(
          item.activeIngredientHint || med?.genericComposition || item.rawText,
        );

        // Allergy match
        for (const allergy of allergies) {
          if (allergy && ingredientText.includes(allergy)) {
            warnings.push({
              severity: 'HIGH',
              code: 'PATIENT_ALLERGY_MATCH',
              message: `Recorded patient allergy "${allergy}" matches "${item.rawText}".`,
            });
          }
        }

        // Duplicate active ingredient detection across Rx lines
        const baseIngredientKey = ingredientText.split(' ')[0] ?? ingredientText;
        if (baseIngredientKey.length >= 4) {
          const prevItem = seenIngredients.get(baseIngredientKey);
          if (prevItem) {
            warnings.push({
              severity: 'MEDIUM',
              code: 'DUPLICATE_ACTIVE_INGREDIENT',
              message: `Duplicate active ingredient "${baseIngredientKey}" detected across "${prevItem}" and "${item.rawText}".`,
            });
          } else {
            seenIngredients.set(baseIngredientKey, item.rawText);
          }
        }

        // Schedule H1/X/NDPS alert
        if (med && (med.scheduleClass === 'H1' || med.scheduleClass === 'X' || med.scheduleClass === 'NDPS')) {
          warnings.push({
            severity: 'INFO',
            code: 'SCHEDULE_CONTROLLED',
            message: `${med.brandName} is Schedule ${med.scheduleClass}; statutory register entry required on dispensing.`,
          });
        }
      }

      const rx = await tx.prescription.create({
        data: {
          id: generateUuidV7(),
          organizationId: profile.organizationId,
          branchId,
          customerId: input.customerId ?? null,
          patientName: input.patientName,
          prescriberName: input.prescriberName,
          prescriberRegNo: input.prescriberRegNo ?? null,
          rxDate: new Date(input.rxDate),
          notes: input.notes ?? null,
          itemsJson: input.items,
          safetyWarningsJson: warnings as unknown as object[],
          verificationStatus: 'PENDING',
          createdByUserId: profile.userId,
        },
      });

      await this.audit.record(
        {
          actorDomain: 'TENANT',
          actorUserId: profile.userId,
          organizationId: profile.organizationId,
          branchId,
          action: 'PRESCRIPTION_CAPTURED',
          resourceType: 'prescription',
          resourceId: rx.id,
          correlationId: meta.correlationId,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: { itemCount: input.items.length, warningCount: warnings.length },
        },
        tx,
      );

      return rx;
    });
  }

  async listPrescriptions(organizationId: string, branchId: string) {
    return this.prisma.withTenant(organizationId, (tx) =>
      tx.prescription.findMany({
        where: { organizationId, branchId },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
    );
  }

  async verifyPrescription(
    profile: TenantSessionProfile,
    branchId: string,
    prescriptionId: string,
    input: VerifyPrescriptionInput,
    meta: RequestMeta,
  ) {
    return this.prisma.withTenant(profile.organizationId, async (tx) => {
      const user = await tx.tenantUser.findUniqueOrThrow({
        where: { id: profile.userId },
        select: { pharmacistRegNo: true },
      });

      const isRegisteredPharmacistRole = profile.roles.some(
        (r) => r.roleCode === 'REGISTERED_PHARMACIST' || r.roleCode === 'OWNER',
      );

      if (!user.pharmacistRegNo && !isRegisteredPharmacistRole) {
        throw new ForbiddenException({
          code: 'PHARMACIST_REGISTRATION_REQUIRED',
          message: 'Only an authorized Registered Pharmacist can verify or reject prescriptions',
        });
      }

      const rx = await tx.prescription.findFirst({
        where: { id: prescriptionId, organizationId: profile.organizationId, branchId },
      });
      if (!rx) {
        throw new NotFoundException({ code: 'PRESCRIPTION_NOT_FOUND', message: 'Prescription not found' });
      }
      if (rx.verificationStatus !== 'PENDING') {
        throw new BadRequestException({
          code: 'PRESCRIPTION_ALREADY_REVIEWED',
          message: `Prescription is already ${rx.verificationStatus}`,
        });
      }

      const updated = await tx.prescription.update({
        where: { id: prescriptionId },
        data: {
          verificationStatus: input.decision,
          pharmacistNotes: input.pharmacistNotes ?? null,
          verifiedByPharmacistId: profile.userId,
          verifiedAt: new Date(),
        },
      });

      await this.audit.record(
        {
          actorDomain: 'TENANT',
          actorUserId: profile.userId,
          organizationId: profile.organizationId,
          branchId,
          action: `PRESCRIPTION_${input.decision}`,
          resourceType: 'prescription',
          resourceId: prescriptionId,
          correlationId: meta.correlationId,
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
          metadata: { pharmacistRegNo: user.pharmacistRegNo },
        },
        tx,
      );

      return updated;
    });
  }
}
