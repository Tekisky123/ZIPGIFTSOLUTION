import { posAuthorizedFetch } from '../lib/pos-api';
import {
  posDb,
  type CachedCatalogVariant,
  type CachedPosOffer,
  type PendingPosSale,
} from '../db/pos-db';

export interface PosBranchContext {
  branchId: string;
  branchCode: string;
  branchName: string;
  stateCode: string;
  defaultWarehouseId: string;
  registerId: string;
}

export async function pullCatalogToLocal(
  accessToken: string,
  branchId?: string
): Promise<{ branch: PosBranchContext; count: number }> {
  const qs = branchId ? `?branchId=${encodeURIComponent(branchId)}` : '';
  const res = await posAuthorizedFetch(`/pos/sync/catalog${qs}`, {}, accessToken);
  const json = (await res.json()) as {
    success: boolean;
    data?: {
      branch: {
        id: string;
        code: string;
        name: string;
        stateCode: string;
        defaultWarehouseId: string;
        registers: Array<{ id: string }>;
      };
      syncedAt: string;
      offers?: CachedPosOffer[];
      items: CachedCatalogVariant[];
    };
    error?: { message: string };
  };

  if (!json.success || !json.data) {
    throw new Error(json.error?.message ?? 'Catalog sync failed');
  }

  const branchCtx: PosBranchContext = {
    branchId: json.data.branch.id,
    branchCode: json.data.branch.code,
    branchName: json.data.branch.name,
    stateCode: json.data.branch.stateCode,
    defaultWarehouseId: json.data.branch.defaultWarehouseId,
    registerId: json.data.branch.registers[0]?.id ?? '',
  };

  await posDb.transaction('rw', posDb.catalog, posDb.offers, posDb.meta, async () => {
    await posDb.catalog.clear();
    await posDb.catalog.bulkPut(json.data!.items);
    await posDb.offers.clear();
    if (json.data!.offers && json.data!.offers.length > 0) {
      await posDb.offers.bulkPut(json.data!.offers);
    }
    await posDb.meta.put({ key: 'branchContext', value: branchCtx });
    await posDb.meta.put({ key: 'lastSyncedAt', value: json.data!.syncedAt });
  });

  return { branch: branchCtx, count: json.data.items.length };
}

export async function enqueueOfflineSale(sale: PendingPosSale) {
  await posDb.transaction('rw', posDb.outbox, posDb.catalog, async () => {
    await posDb.outbox.put(sale);
    for (const item of sale.items) {
      const existing = await posDb.catalog.get(item.variantId);
      if (existing) {
        await posDb.catalog.update(item.variantId, {
          availableQty: existing.availableQty - item.quantity,
        });
      }
    }
  });
}

export async function syncPendingOutbox(accessToken: string): Promise<{
  syncedCount: number;
  conflictCount: number;
}> {
  const pending = await posDb.outbox
    .where('syncStatus')
    .anyOf(['PENDING', 'FAILED'])
    .sortBy('posOfflineCreatedAt');

  if (pending.length === 0) {
    return { syncedCount: 0, conflictCount: 0 };
  }

  const first = pending[0]!;
  const res = await posAuthorizedFetch(
    '/pos/sync/batch',
    {
      method: 'POST',
      body: JSON.stringify({
        registerId: first.registerId,
        branchId: first.branchId,
        transactions: pending.map((p) => ({
          clientTxId: p.clientTxId,
          branchId: p.branchId,
          warehouseId: p.warehouseId,
          cashSessionId: p.cashSessionId,
          customerPhone: p.customerPhone,
          customerName: p.customerName,
          customerAddress: p.customerAddress,
          couponCode: p.couponCode,
          orderDiscountAmount: p.orderDiscountAmount,
          posOfflineCreatedAt: p.posOfflineCreatedAt,
          items: p.items,
          payments: p.payments,
        })),
      }),
    },
    accessToken,
  );

  const json = (await res.json()) as {
    success: boolean;
    data?: {
      results: Array<{
        clientTxId: string;
        syncStatus: 'APPLIED' | 'DUPLICATE_SKIPPED' | 'CONFLICT_FLAGGED' | 'REJECTED';
        error?: string;
      }>;
    };
  };

  if (!json.success || !json.data) {
    return { syncedCount: 0, conflictCount: 0 };
  }

  let syncedCount = 0;
  let conflictCount = 0;

  for (const r of json.data.results) {
    if (r.syncStatus === 'APPLIED' || r.syncStatus === 'DUPLICATE_SKIPPED') {
      await posDb.outbox.update(r.clientTxId, { syncStatus: 'SYNCED' });
      syncedCount++;
    } else if (r.syncStatus === 'CONFLICT_FLAGGED') {
      await posDb.outbox.update(r.clientTxId, { syncStatus: 'CONFLICT_FLAGGED' });
      conflictCount++;
    } else {
      await posDb.outbox.update(r.clientTxId, {
        syncStatus: 'FAILED',
        lastError: r.error ?? 'Rejected by server',
      });
    }
  }

  return { syncedCount, conflictCount };
}
