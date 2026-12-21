'use client';

import React, { useCallback, useEffect, useState } from 'react';
import type { SmartBiDashboardResponse } from '@medrishi/types';
import { Badge, Card, EmptyState, LoadingState, Select } from '@medrishi/ui';
import { useTenantAuth } from '@/components/pharmacy-shell';
import { apiRequest } from '@/lib/api';

export default function SmartAnalyticsPage() {
  const { token, activeBranchId } = useTenantAuth();
  const [lookbackDays, setLookbackDays] = useState('30');
  const [horizonDays, setHorizonDays] = useState('14');
  const [data, setData] = useState<SmartBiDashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadBi = useCallback(async () => {
    if (!token || !activeBranchId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<SmartBiDashboardResponse>(
        `/app/branches/${activeBranchId}/analytics/bi?lookbackDays=${lookbackDays}&horizonDays=${horizonDays}`,
        { token },
      );
      setData(res);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [token, activeBranchId, lookbackDays, horizonDays]);

  useEffect(() => {
    void loadBi();
  }, [loadBi]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">Smart Stock & Business Intelligence</h1>
          <p className="text-sm text-slate-500">
            Demand forecasting with confidence bounds, dead-stock detection, product profitability, and multi-branch performance.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Select value={lookbackDays} onChange={(e) => setLookbackDays(e.target.value)}>
            <option value="14">Lookback: 14d</option>
            <option value="30">Lookback: 30d</option>
            <option value="60">Lookback: 60d</option>
            <option value="90">Lookback: 90d</option>
          </Select>
          <Select value={horizonDays} onChange={(e) => setHorizonDays(e.target.value)}>
            <option value="7">Forecast: 7d</option>
            <option value="14">Forecast: 14d</option>
            <option value="30">Forecast: 30d</option>
          </Select>
        </div>
      </div>

      {loading && <LoadingState label="Computing demand forecasts and profitability..." />}
      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {data && (
        <>
          <div className="rounded-lg border border-teal-200 bg-teal-50 px-4 py-3 text-xs text-teal-800 dark:border-teal-900 dark:bg-teal-950/40 dark:text-teal-200">
            <strong>Model Assumptions:</strong> {data.assumptionsSummary}
          </div>

          <Card className="p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold">Demand Forecasts & Advisory Reorder Quantities</h2>
              <Badge tone="warning">Advisory Only — Requires Human PO Approval</Badge>
            </div>
            {data.forecasts.length === 0 ? (
              <EmptyState title="No forecast data yet" description="Record POS sales to generate demand velocity forecasts." />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-slate-500 dark:border-slate-800">
                    <tr>
                      <th className="py-2 pr-3">Medicine</th>
                      <th className="py-2 pr-3">In Stock</th>
                      <th className="py-2 pr-3">Avg/Day</th>
                      <th className="py-2 pr-3">Predicted ({data.forecastHorizonDays}d)</th>
                      <th className="py-2 pr-3">95% CI</th>
                      <th className="py-2 pr-3">Confidence</th>
                      <th className="py-2 pr-3">Suggested Reorder</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {data.forecasts.map((f) => (
                      <tr key={f.tenantMedicineId} title={f.assumptions}>
                        <td className="py-2 pr-3 font-medium">
                          <div>{f.brandName}</div>
                          <div className="text-[11px] text-slate-500">{f.genericComposition}</div>
                        </td>
                        <td className="py-2 pr-3">{f.currentAvailableUnits}</td>
                        <td className="py-2 pr-3">{f.avgDailySalesUnits}</td>
                        <td className="py-2 pr-3 font-semibold">{f.predictedDemandUnits}</td>
                        <td className="py-2 pr-3">
                          [{f.confidenceIntervalLow} – {f.confidenceIntervalHigh}]
                        </td>
                        <td className="py-2 pr-3">
                          <Badge tone={f.confidenceScore >= 0.7 ? 'success' : 'warning'}>
                            {(f.confidenceScore * 100).toFixed(0)}%
                          </Badge>
                        </td>
                        <td className="py-2 pr-3">
                          {f.suggestedReorderUnits > 0 ? (
                            <Badge tone="warning">+{f.suggestedReorderUnits} units</Badge>
                          ) : (
                            <Badge tone="success">Sufficient</Badge>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="p-5">
              <h2 className="mb-3 text-sm font-semibold">Dead Stock (Zero Sales in 60 Days)</h2>
              {data.deadStock.length === 0 ? (
                <EmptyState title="No dead stock" description="All active stocked items have recorded recent movement." />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 text-slate-500">
                      <tr>
                        <th className="py-2 pr-3">Medicine</th>
                        <th className="py-2 pr-3">Units</th>
                        <th className="py-2 pr-3">Cost Value</th>
                        <th className="py-2 pr-3">Nearest Expiry</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {data.deadStock.map((d) => (
                        <tr key={d.tenantMedicineId}>
                          <td className="py-2 pr-3 font-medium">{d.brandName}</td>
                          <td className="py-2 pr-3">{d.availableUnits}</td>
                          <td className="py-2 pr-3">INR {d.stockValueAtCost.toFixed(2)}</td>
                          <td className="py-2 pr-3">{d.nearestExpiryDate ?? '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>

            <Card className="p-5">
              <h2 className="mb-3 text-sm font-semibold">Top Profitable Products ({data.lookbackDays}d)</h2>
              {data.topProfitableProducts.length === 0 ? (
                <EmptyState title="No sales data" description="Complete POS sales to compute product margins." />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 text-slate-500">
                      <tr>
                        <th className="py-2 pr-3">Medicine</th>
                        <th className="py-2 pr-3">Units</th>
                        <th className="py-2 pr-3">Revenue</th>
                        <th className="py-2 pr-3">Gross Profit</th>
                        <th className="py-2 pr-3">Margin</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {data.topProfitableProducts.map((p) => (
                        <tr key={p.tenantMedicineId}>
                          <td className="py-2 pr-3 font-medium">{p.brandName}</td>
                          <td className="py-2 pr-3">{p.unitsSold}</td>
                          <td className="py-2 pr-3">INR {p.revenue.toFixed(2)}</td>
                          <td className="py-2 pr-3 font-semibold text-emerald-600">
                            INR {p.grossProfit.toFixed(2)}
                          </td>
                          <td className="py-2 pr-3">{p.grossMarginPct}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </div>

          <Card className="p-5">
            <h2 className="mb-3 text-sm font-semibold">Multi-Branch Performance Comparison</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-2 pr-3">Branch</th>
                    <th className="py-2 pr-3">Revenue ({data.lookbackDays}d)</th>
                    <th className="py-2 pr-3">Stock Cost Valuation</th>
                    <th className="py-2 pr-3">Expiring Within 60d</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data.branchComparison.map((b) => (
                    <tr key={b.branchId}>
                      <td className="py-2 pr-3 font-medium">{b.branchName}</td>
                      <td className="py-2 pr-3">INR {b.revenue30d.toFixed(2)}</td>
                      <td className="py-2 pr-3">INR {b.stockValuationAtCost.toFixed(2)}</td>
                      <td className="py-2 pr-3">{b.expiringWithin60DaysCount} batches</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
