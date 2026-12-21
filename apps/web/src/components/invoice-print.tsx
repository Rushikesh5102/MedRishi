'use client';

import React from 'react';
import { BRANDING } from '@/config/branding';
import { Printer, X } from 'lucide-react';
import { Button } from '@medrishi/ui';

export interface PrintableInvoice {
  invoiceNumber: string;
  billedAt: string;
  syncStatus?: string;
  patientName?: string | null;
  prescriberName?: string | null;
  subtotalTaxable: number;
  discountTotal: number;
  cgstTotal: number;
  sgstTotal: number;
  igstTotal: number;
  roundOff: number;
  grandTotal: number;
  branch?: {
    code: string;
    name: string;
    gstin: string | null;
    addressLine1: string;
    city: string;
    stateCode: string;
    pincode: string;
  } | null;
  items: Array<{
    medicineName: string;
    batchNumber: string;
    expiryDate: string;
    hsnCode: string;
    quantityUnits: number;
    mrpPerUnit: number;
    unitSellingPrice: number;
    gstRate: number;
    lineTotal: number;
  }>;
  payments: Array<{ method: string; amount: number }>;
}

export function InvoicePrintModal({
  invoice,
  onClose,
}: {
  invoice: PrintableInvoice;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 print:static print:bg-white print:p-0">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white p-6 text-slate-900 shadow-2xl print:max-h-none print:shadow-none">
        <div className="mb-4 flex items-center justify-between border-b border-slate-200 pb-3 print:hidden">
          <div className="text-sm font-semibold">GST Tax Invoice Preview (80mm / A4 Print Ready)</div>
          <div className="flex gap-2">
            <Button size="sm" onClick={() => window.print()}>
              <Printer className="h-4 w-4" /> Print Invoice
            </Button>
            <Button size="sm" variant="outline" onClick={onClose}>
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>

        <div className="space-y-4 text-xs">
          <div className="text-center">
            <div className="text-base font-bold">{invoice.branch?.name ?? 'MedRishi Pharmacy'}</div>
            {invoice.branch ? (
              <div className="text-slate-600">
                {invoice.branch.addressLine1}, {invoice.branch.city} - {invoice.branch.pincode} (State{' '}
                {invoice.branch.stateCode})
              </div>
            ) : null}
            {invoice.branch?.gstin ? (
              <div className="font-mono font-semibold">GSTIN: {invoice.branch.gstin}</div>
            ) : null}
            <div className="mt-1 font-semibold uppercase tracking-wider">Tax Invoice / Cash Memo</div>
          </div>

          <div className="grid grid-cols-2 gap-2 border-y border-slate-300 py-2">
            <div>
              <div><span className="font-semibold">Invoice No:</span> {invoice.invoiceNumber}</div>
              <div><span className="font-semibold">Date:</span> {new Date(invoice.billedAt).toLocaleString()}</div>
            </div>
            <div className="text-right">
              {invoice.patientName ? <div><span className="font-semibold">Patient:</span> {invoice.patientName}</div> : null}
              {invoice.prescriberName ? <div><span className="font-semibold">Prescriber:</span> {invoice.prescriberName}</div> : null}
              {invoice.syncStatus ? <div><span className="font-semibold">Mode:</span> {invoice.syncStatus}</div> : null}
            </div>
          </div>

          <table className="w-full text-left">
            <thead className="border-b border-slate-300">
              <tr>
                <th className="py-1">Item / Batch / Exp</th>
                <th className="py-1">HSN</th>
                <th className="py-1 text-right">Qty</th>
                <th className="py-1 text-right">MRP</th>
                <th className="py-1 text-right">GST%</th>
                <th className="py-1 text-right">Amt (₹)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {invoice.items.map((item, idx) => (
                <tr key={idx}>
                  <td className="py-1.5">
                    <div className="font-medium">{item.medicineName}</div>
                    <div className="text-[10px] text-slate-500">
                      Batch: {item.batchNumber} · Exp: {item.expiryDate}
                    </div>
                  </td>
                  <td className="py-1.5 font-mono">{item.hsnCode}</td>
                  <td className="py-1.5 text-right">{item.quantityUnits}</td>
                  <td className="py-1.5 text-right">{item.mrpPerUnit.toFixed(2)}</td>
                  <td className="py-1.5 text-right">{item.gstRate}%</td>
                  <td className="py-1.5 text-right font-medium">{item.lineTotal.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="border-t border-slate-300 pt-2 space-y-1 text-right">
            <div>Taxable Value: ₹{invoice.subtotalTaxable.toFixed(2)}</div>
            {invoice.discountTotal > 0 ? <div>Discount: -₹{invoice.discountTotal.toFixed(2)}</div> : null}
            <div>
              CGST: ₹{invoice.cgstTotal.toFixed(2)} | SGST: ₹{invoice.sgstTotal.toFixed(2)}
              {invoice.igstTotal > 0 ? ` | IGST: ₹${invoice.igstTotal.toFixed(2)}` : ''}
            </div>
            <div>Round Off: ₹{invoice.roundOff.toFixed(2)}</div>
            <div className="text-base font-bold">Grand Total: ₹{invoice.grandTotal.toFixed(2)}</div>
          </div>

          <div className="border-t border-slate-200 pt-2 flex justify-between text-[11px] text-slate-600">
            <div>
              Payments: {invoice.payments.map((p) => `${p.method} ₹${p.amount.toFixed(2)}`).join(' · ')}
            </div>
            <div>{BRANDING.documentAttribution}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
