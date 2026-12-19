import Dexie, { type Table } from 'dexie';

export interface CachedCatalogVariant {
  variantId: string;
  productId: string;
  productName: string;
  variantName: string;
  categoryName: string;
  sku: string;
  barcodes: string[];
  imageUrl?: string | null;
  mrp: number;
  regularPrice?: number;
  discountPrice?: number | null;
  sellingPrice: number;
  gstRatePercent: number;
  hsnCode: string;
  isTaxInclusive: boolean;
  availableQty: number;
}

export interface CachedPosOffer {
  id: string;
  code: string;
  title: string;
  discountType: 'PERCENT' | 'FLAT' | 'FREE_GIFT_WRAP';
  discountValue: number;
  minOrderAmount: number;
  maxDiscountAmount: number | null;
}

export interface PendingPosSale {
  clientTxId: string;
  branchId: string;
  warehouseId: string;
  registerId: string;
  cashSessionId: string | null;
  customerPhone?: string;
  customerName?: string;
  customerAddress?: string;
  couponCode?: string;
  orderDiscountAmount: number;
  posOfflineCreatedAt: string;
  items: Array<{ variantId: string; quantity: number; discountAmount: number }>;
  payments: Array<{ method: 'CASH' | 'UPI' | 'CARD'; amount: number; reference?: string }>;
  syncStatus: 'PENDING' | 'SYNCED' | 'CONFLICT_FLAGGED' | 'FAILED';
  lastError?: string;
  receiptSnapshot: {
    orderNumber: string;
    couponCode?: string;
    discountTotal?: number;
    itemOfferSavingsTotal?: number;
    grandTotal: number;
    cgstTotal: number;
    sgstTotal: number;
    lines: Array<{
      name: string;
      qty: number;
      regularPrice?: number;
      price: number;
      total: number;
    }>;
  };
}

export interface PosMetaRecord {
  key: string;
  value: unknown;
}

class PosOfflineDatabase extends Dexie {
  catalog!: Table<CachedCatalogVariant, string>;
  offers!: Table<CachedPosOffer, string>;
  outbox!: Table<PendingPosSale, string>;
  meta!: Table<PosMetaRecord, string>;

  constructor() {
    super('GiftSolutionOnlinePOS');
    this.version(1).stores({
      catalog: 'variantId, sku, productName, *barcodes',
      outbox: 'clientTxId, syncStatus, posOfflineCreatedAt',
      meta: 'key',
    });
    this.version(2).stores({
      catalog: 'variantId, sku, productName, *barcodes',
      offers: 'id, code',
      outbox: 'clientTxId, syncStatus, posOfflineCreatedAt',
      meta: 'key',
    });
  }
}

export const posDb = new PosOfflineDatabase();

export async function requestPersistentStorage(): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
    return navigator.storage.persist();
  }
  return false;
}

export async function exportPendingOutboxBackup(): Promise<string> {
  const pending = await posDb.outbox.toArray();
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      count: pending.length,
      transactions: pending,
    },
    null,
    2
  );
}
