import type { CartItem, Product } from '../types';

/** Remap cart lines onto another store catalog by SKU (backend checkout groups by product.storeId). */
export function remapCartToStoreCatalog(
  previousCart: CartItem[],
  previousProducts: Product[],
  nextProducts: Product[],
): { remapped: CartItem[]; dropped: number } {
  const remapped: CartItem[] = [];
  let dropped = 0;
  for (const item of previousCart) {
    const previous = previousProducts.find((product) => product.id === item.productId);
    if (!previous?.sku) {
      dropped += 1;
      continue;
    }
    const match = nextProducts.find((product) => product.sku === previous.sku && product.inStock);
    if (!match) {
      dropped += 1;
      continue;
    }
    remapped.push({ productId: match.id, quantity: item.quantity });
  }
  return { remapped, dropped };
}

export function checkoutItemsFingerprint(items: { productId: string; quantity: number }[]) {
  return items
    .map((item) => `${item.productId}:${item.quantity}`)
    .sort()
    .join('|');
}
