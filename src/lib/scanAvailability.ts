import type { ScanIdentifyResult } from '@/lib/api';
import type { StoreAvailability } from '@/types';

/** Map cross-store availability API rows onto the scan result availability shape. */
export function availabilityFromStoreRows(
  stores: StoreAvailability[],
  selectedStoreId?: string | null,
): NonNullable<ScanIdentifyResult['availability']> {
  const rows = stores.map((row) => ({
    productId: row.productId,
    storeId: row.storeId,
    storeName: row.storeName,
    price: row.price,
    stock: row.stock,
    inStock: row.inStock,
    selected: Boolean(selectedStoreId && row.storeId === selectedStoreId),
  }));
  const selectedStore =
    (selectedStoreId ? rows.find((row) => row.storeId === selectedStoreId) : undefined) ||
    rows.find((row) => row.selected) ||
    null;
  return {
    selectedStore,
    otherStores: rows.filter((row) => !selectedStore || row.storeId !== selectedStore.storeId),
  };
}

/** Prefer the sellable product row for the customer's selected pharmacy when adding to cart. */
export function resolveScanCartProductId(
  identifyResult: ScanIdentifyResult | null | undefined,
  fallbackProductId: string,
): string {
  const selected = identifyResult?.availability?.selectedStore;
  if (selected?.inStock && selected.productId) return selected.productId;
  return fallbackProductId;
}

export function isBarcodeMiss(result: ScanIdentifyResult | null | undefined): boolean {
  if (!result) return true;
  if (result.exactMatch) return false;
  const status = result.matchStatus;
  return status === 'unidentified' || status === 'pending_review' || status === 'failed' || !status;
}
