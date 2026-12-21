import { Injectable } from '@nestjs/common';
import type {
  DeadStockItem,
  DemandForecastItem,
  ProfitabilitySummaryItem,
  SmartBiDashboardResponse,
} from '@medrishi/types';
import { PrismaService } from '../prisma/prisma.module.js';

@Injectable()
export class SmartBiService {
  constructor(private readonly prisma: PrismaService) {}

  async getSmartBiDashboard(
    organizationId: string,
    branchId: string,
    lookbackDays = 30,
    horizonDays = 14,
  ): Promise<SmartBiDashboardResponse> {
    const now = new Date();
    const lookbackStart = new Date(now.getTime() - lookbackDays * 86_400_000);
    const deadStockStart = new Date(now.getTime() - 60 * 86_400_000);
    const expiringCutoff = new Date(now.getTime() + 60 * 86_400_000);

    return this.prisma.withTenant(organizationId, async (tx) => {
      const [medicines, batches, recentItems, allSales60d, branches, orgBatches, orgInvoices30d] =
        await Promise.all([
          tx.tenantMedicine.findMany({
            where: { organizationId, isActive: true },
            select: {
              id: true,
              brandName: true,
              genericComposition: true,
            },
          }),
          tx.inventoryBatch.findMany({
            where: {
              organizationId,
              branchId,
              isQuarantined: false,
              currentQtyUnits: { gt: 0 },
              expiryDate: { gt: now },
            },
            select: {
              tenantMedicineId: true,
              currentQtyUnits: true,
              purchaseRate: true,
              expiryDate: true,
            },
          }),
          tx.salesInvoiceItem.findMany({
            where: {
              organizationId,
              invoice: {
                branchId,
                billedAt: { gte: lookbackStart },
              },
            },
            select: {
              tenantMedicineId: true,
              quantityUnits: true,
              lineTotal: true,
              unitCost: true,
              invoice: { select: { billedAt: true } },
            },
          }),
          tx.salesInvoiceItem.findMany({
            where: {
              organizationId,
              invoice: {
                branchId,
                billedAt: { gte: deadStockStart },
              },
            },
            select: {
              tenantMedicineId: true,
              invoice: { select: { billedAt: true } },
            },
          }),
          tx.branch.findMany({
            where: { organizationId, isActive: true },
            select: { id: true, name: true },
          }),
          tx.inventoryBatch.findMany({
            where: { organizationId, isQuarantined: false, currentQtyUnits: { gt: 0 } },
            select: { branchId: true, currentQtyUnits: true, purchaseRate: true, expiryDate: true },
          }),
          tx.salesInvoice.findMany({
            where: {
              organizationId,
              billedAt: { gte: lookbackStart },
            },
            select: { branchId: true, grandTotal: true },
          }),
        ]);

      const medMap = new Map(medicines.map((m) => [m.id, m]));

      // Aggregate branch stock per medicine
      const stockByMed = new Map<
        string,
        { units: number; costValue: number; nearestExpiry: Date | null }
      >();
      for (const b of batches) {
        const cur = stockByMed.get(b.tenantMedicineId) ?? {
          units: 0,
          costValue: 0,
          nearestExpiry: null,
        };
        cur.units += b.currentQtyUnits;
        cur.costValue += b.currentQtyUnits * Number(b.purchaseRate);
        if (!cur.nearestExpiry || b.expiryDate < cur.nearestExpiry) {
          cur.nearestExpiry = b.expiryDate;
        }
        stockByMed.set(b.tenantMedicineId, cur);
      }

      // Aggregate sales per medicine over lookbackDays + daily buckets for std dev
      const salesByMed = new Map<
        string,
        {
          totalUnits: number;
          revenue: number;
          cost: number;
          dailyMap: Map<string, number>;
        }
      >();
      for (const item of recentItems) {
        const cur = salesByMed.get(item.tenantMedicineId) ?? {
          totalUnits: 0,
          revenue: 0,
          cost: 0,
          dailyMap: new Map(),
        };
        cur.totalUnits += item.quantityUnits;
        cur.revenue += Number(item.lineTotal);
        cur.cost += item.quantityUnits * Number(item.unitCost);
        const dayKey = item.invoice.billedAt.toISOString().slice(0, 10);
        cur.dailyMap.set(dayKey, (cur.dailyMap.get(dayKey) ?? 0) + item.quantityUnits);
        salesByMed.set(item.tenantMedicineId, cur);
      }

      // Forecasts (for medicines with sales or active stock)
      const forecasts: DemandForecastItem[] = [];
      for (const med of medicines) {
        const sales = salesByMed.get(med.id);
        const stock = stockByMed.get(med.id)?.units ?? 0;
        if (!sales && stock === 0) continue;

        const totalUnits = sales?.totalUnits ?? 0;
        const avgDaily = totalUnits / lookbackDays;
        const activeDays = sales?.dailyMap.size ?? 0;

        // Sample daily variance across all lookbackDays
        let sumSqDiff = 0;
        if (sales) {
          for (const qty of sales.dailyMap.values()) {
            sumSqDiff += Math.pow(qty - avgDaily, 2);
          }
          const zeroDays = Math.max(0, lookbackDays - sales.dailyMap.size);
          sumSqDiff += zeroDays * Math.pow(0 - avgDaily, 2);
        }
        const dailyStdDev = Math.sqrt(sumSqDiff / Math.max(1, lookbackDays));
        const horizonStdDev = dailyStdDev * Math.sqrt(horizonDays);
        const predictedDemandUnits = Math.round(avgDaily * horizonDays);
        const ciLow = Math.max(0, Math.floor(predictedDemandUnits - 1.96 * horizonStdDev));
        const ciHigh = Math.ceil(predictedDemandUnits + 1.96 * horizonStdDev);
        const confidenceScore = Number(
          Math.min(0.92, Math.max(0.45, 0.45 + (activeDays / Math.max(1, lookbackDays)) * 0.47)).toFixed(2),
        );
        const daysOfCoverRemaining =
          avgDaily > 0 ? Number((stock / avgDaily).toFixed(1)) : null;
        const suggestedReorderUnits = Math.max(0, ciHigh - stock);

        if (predictedDemandUnits > 0 || suggestedReorderUnits > 0) {
          forecasts.push({
            tenantMedicineId: med.id,
            brandName: med.brandName,
            genericComposition: med.genericComposition,
            currentAvailableUnits: stock,
            avgDailySalesUnits: Number(avgDaily.toFixed(2)),
            lookbackDays,
            forecastHorizonDays: horizonDays,
            predictedDemandUnits,
            confidenceIntervalLow: ciLow,
            confidenceIntervalHigh: ciHigh,
            confidenceScore,
            suggestedReorderUnits,
            daysOfCoverRemaining,
            assumptions: `Moving average over ${lookbackDays}d (${activeDays} active billing days) with 95% normal CI; assumes stable demand without seasonal spikes.`,
            requiresHumanApproval: true,
          });
        }
      }
      forecasts.sort((a, b) => b.suggestedReorderUnits - a.suggestedReorderUnits || b.predictedDemandUnits - a.predictedDemandUnits);

      // Dead stock (active stock with 0 sales in last 60 days)
      const sold60dSet = new Set(allSales60d.map((s) => s.tenantMedicineId));
      const deadStock: DeadStockItem[] = [];
      for (const [medId, st] of stockByMed.entries()) {
        if (!sold60dSet.has(medId) && st.units > 0) {
          const med = medMap.get(medId);
          if (!med) continue;
          deadStock.push({
            tenantMedicineId: medId,
            brandName: med.brandName,
            genericComposition: med.genericComposition,
            availableUnits: st.units,
            stockValueAtCost: Number(st.costValue.toFixed(2)),
            daysSinceLastSale: null,
            nearestExpiryDate: st.nearestExpiry ? st.nearestExpiry.toISOString().slice(0, 10) : null,
          });
        }
      }
      deadStock.sort((a, b) => b.stockValueAtCost - a.stockValueAtCost);

      // Top profitable products
      const topProfitableProducts: ProfitabilitySummaryItem[] = [];
      for (const [medId, s] of salesByMed.entries()) {
        const med = medMap.get(medId);
        if (!med) continue;
        const grossProfit = s.revenue - s.cost;
        const grossMarginPct = s.revenue > 0 ? (grossProfit / s.revenue) * 100 : 0;
        topProfitableProducts.push({
          tenantMedicineId: medId,
          brandName: med.brandName,
          unitsSold: s.totalUnits,
          revenue: Number(s.revenue.toFixed(2)),
          estimatedCost: Number(s.cost.toFixed(2)),
          grossProfit: Number(grossProfit.toFixed(2)),
          grossMarginPct: Number(grossMarginPct.toFixed(1)),
        });
      }
      topProfitableProducts.sort((a, b) => b.grossProfit - a.grossProfit);

      // Branch comparison across org
      const branchComparison = branches.map((br) => {
        const rev = orgInvoices30d
          .filter((inv) => inv.branchId === br.id)
          .reduce((acc, inv) => acc + Number(inv.grandTotal), 0);
        const brBatches = orgBatches.filter((b) => b.branchId === br.id);
        const val = brBatches.reduce(
          (acc, b) => acc + b.currentQtyUnits * Number(b.purchaseRate),
          0,
        );
        const expCount = brBatches.filter((b) => b.expiryDate <= expiringCutoff).length;
        return {
          branchId: br.id,
          branchName: br.name,
          revenue30d: Number(rev.toFixed(2)),
          stockValuationAtCost: Number(val.toFixed(2)),
          expiringWithin60DaysCount: expCount,
        };
      });

      return {
        branchId,
        generatedAt: now.toISOString(),
        lookbackDays,
        forecastHorizonDays: horizonDays,
        forecasts: forecasts.slice(0, 25),
        deadStock: deadStock.slice(0, 25),
        topProfitableProducts: topProfitableProducts.slice(0, 25),
        branchComparison,
        assumptionsSummary: `Forecasts use ${lookbackDays}-day historical POS billing velocity projected over ${horizonDays} days with 95% confidence bounds. Reorder quantities are advisory only and require human PO approval.`,
      };
    });
  }
}
