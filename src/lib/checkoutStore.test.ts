import assert from 'node:assert/strict';
import { test } from 'node:test';

import { checkoutItemsFingerprint, remapCartToStoreCatalog } from './checkoutStore';
import type { CartItem, Product } from '../types';

function product(partial: Partial<Product> & Pick<Product, 'id' | 'sku' | 'storeId'>): Product {
  return {
    name: partial.name || partial.sku,
    brand: 'Brand',
    price: 10,
    unitLabel: 'pack',
    packSize: '10',
    description: '',
    longDescription: '',
    category: 'General',
    inStock: partial.inStock ?? true,
    cardTone: 'mint',
    bottleTone: '#fff',
    ...partial,
  };
}

test('remapCartToStoreCatalog maps SKUs onto the selected store catalog', () => {
  const previousProducts = [
    product({ id: 'p-a1', sku: 'SKU-1', storeId: 'store-a', inStock: true }),
    product({ id: 'p-a2', sku: 'SKU-2', storeId: 'store-a', inStock: true }),
  ];
  const nextProducts = [
    product({ id: 'p-b1', sku: 'SKU-1', storeId: 'store-b', inStock: true }),
    product({ id: 'p-b2', sku: 'SKU-2', storeId: 'store-b', inStock: false }),
  ];
  const cart: CartItem[] = [
    { productId: 'p-a1', quantity: 2 },
    { productId: 'p-a2', quantity: 1 },
  ];
  const { remapped, dropped } = remapCartToStoreCatalog(cart, previousProducts, nextProducts);
  assert.equal(dropped, 1);
  assert.deepEqual(remapped, [{ productId: 'p-b1', quantity: 2 }]);
  assert.ok(remapped.every((item) => nextProducts.some((row) => row.id === item.productId && row.storeId === 'store-b')));
});

test('checkoutItemsFingerprint is stable regardless of item order', () => {
  const a = checkoutItemsFingerprint([
    { productId: 'b', quantity: 1 },
    { productId: 'a', quantity: 2 },
  ]);
  const b = checkoutItemsFingerprint([
    { productId: 'a', quantity: 2 },
    { productId: 'b', quantity: 1 },
  ]);
  assert.equal(a, b);
});
