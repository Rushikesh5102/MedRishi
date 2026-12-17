'use client';

import type { PosBranchSnapshot } from '@medrishi/types';
import type { CreatePosInvoiceInput } from '@medrishi/validation';

const DB_NAME = 'medrishi_pos_offline_v1';
const DB_VERSION = 1;

export interface OfflineOutboxRecord {
  clientTxnUuid: string;
  branchId: string;
  terminalCode: string;
  payload: CreatePosInvoiceInput;
  grandTotal: number;
  status: 'PENDING' | 'SYNCED' | 'FAILED';
  errorMessage?: string;
  createdAt: string;
}

export interface OfflineDraftCart {
  branchId: string;
  items: Array<{
    tenantMedicineId: string;
    batchId?: string;
    quantityUnits: number;
    unitSellingPrice: number;
    discountPct: number;
  }>;
  patientName: string;
  patientAddress: string;
  prescriberName: string;
  prescriberAddress: string;
  updatedAt: string;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('snapshots')) {
        db.createObjectStore('snapshots', { keyPath: 'branchId' });
      }
      if (!db.objectStoreNames.contains('outbox')) {
        db.createObjectStore('outbox', { keyPath: 'clientTxnUuid' });
      }
      if (!db.objectStoreNames.contains('drafts')) {
        db.createObjectStore('drafts', { keyPath: 'branchId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveLocalSnapshot(snapshot: PosBranchSnapshot): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('snapshots', 'readwrite');
    tx.objectStore('snapshots').put(snapshot);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function getLocalSnapshot(branchId: string): Promise<PosBranchSnapshot | null> {
  const db = await openDb();
  const res = await new Promise<PosBranchSnapshot | null>((resolve, reject) => {
    const tx = db.transaction('snapshots', 'readonly');
    const req = tx.objectStore('snapshots').get(branchId);
    req.onsuccess = () => resolve((req.result as PosBranchSnapshot | undefined) ?? null);
    req.onerror = () => reject(req.error);
  });
  db.close();
  return res;
}

export async function saveOfflineDraft(draft: OfflineDraftCart): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('drafts', 'readwrite');
    tx.objectStore('drafts').put(draft);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function getOfflineDraft(branchId: string): Promise<OfflineDraftCart | null> {
  const db = await openDb();
  const res = await new Promise<OfflineDraftCart | null>((resolve, reject) => {
    const tx = db.transaction('drafts', 'readonly');
    const req = tx.objectStore('drafts').get(branchId);
    req.onsuccess = () => resolve((req.result as OfflineDraftCart | undefined) ?? null);
    req.onerror = () => reject(req.error);
  });
  db.close();
  return res;
}

export async function clearOfflineDraft(branchId: string): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('drafts', 'readwrite');
    tx.objectStore('drafts').delete(branchId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function enqueueOfflineSale(record: OfflineOutboxRecord): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(['outbox', 'snapshots'], 'readwrite');
    tx.objectStore('outbox').put(record);
    const snapReq = tx.objectStore('snapshots').get(record.branchId);
    snapReq.onsuccess = () => {
      const snap = snapReq.result as PosBranchSnapshot | undefined;
      if (snap) {
        for (const item of record.payload.items) {
          const med = snap.medicines.find((m) => m.id === item.tenantMedicineId);
          if (!med) continue;
          let rem = item.quantityUnits;
          for (const b of med.batches) {
            if (item.batchId && b.id !== item.batchId) continue;
            if (rem <= 0) break;
            const take = Math.min(Math.max(0, b.currentQtyUnits), rem);
            b.currentQtyUnits -= take;
            rem -= take;
          }
        }
        tx.objectStore('snapshots').put(snap);
      }
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function listPendingOutbox(branchId?: string): Promise<OfflineOutboxRecord[]> {
  const db = await openDb();
  const rows = await new Promise<OfflineOutboxRecord[]>((resolve, reject) => {
    const tx = db.transaction('outbox', 'readonly');
    const req = tx.objectStore('outbox').getAll();
    req.onsuccess = () => resolve((req.result as OfflineOutboxRecord[]) ?? []);
    req.onerror = () => reject(req.error);
  });
  db.close();
  return rows.filter((r) => r.status !== 'SYNCED' && (!branchId || r.branchId === branchId));
}

export async function markOutboxSynced(clientTxnUuids: string[]): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('outbox', 'readwrite');
    const store = tx.objectStore('outbox');
    for (const id of clientTxnUuids) {
      const req = store.get(id);
      req.onsuccess = () => {
        const rec = req.result as OfflineOutboxRecord | undefined;
        if (rec) {
          rec.status = 'SYNCED';
          store.put(rec);
        }
      };
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}
