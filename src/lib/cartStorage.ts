import * as Keychain from 'react-native-keychain';
import { Platform } from 'react-native';

import type { CartItem } from '@/types';

const CART_SERVICE = 'hera.customer.cart';

function cartOptions() {
  return Platform.OS === 'android'
    ? {
        service: CART_SERVICE,
        storage: Keychain.STORAGE_TYPE.AES_GCM_NO_AUTH,
      }
    : { service: CART_SERVICE };
}

export async function loadPersistedCart(): Promise<CartItem[]> {
  try {
    const credentials = await Keychain.getGenericPassword(cartOptions());
    if (!credentials) return [];
    const parsed = JSON.parse(credentials.password) as CartItem[];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item) =>
        item &&
        typeof item.productId === 'string' &&
        item.productId &&
        Number.isFinite(item.quantity) &&
        item.quantity > 0,
    );
  } catch {
    return [];
  }
}

export async function persistCart(items: CartItem[]): Promise<void> {
  try {
    if (!items.length) {
      await Keychain.resetGenericPassword({ service: CART_SERVICE }).catch(() => undefined);
      return;
    }
    await Keychain.setGenericPassword('cart', JSON.stringify(items), cartOptions());
  } catch {
    /* non-fatal */
  }
}

export async function clearPersistedCart(): Promise<void> {
  try {
    await Keychain.resetGenericPassword({ service: CART_SERVICE });
  } catch {
    /* non-fatal */
  }
}
