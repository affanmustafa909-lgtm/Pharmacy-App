import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'hera.pending.subscription.refill';

export async function savePendingRefillId(id: string | null) {
  if (!id) {
    await AsyncStorage.removeItem(KEY);
    return;
  }
  await AsyncStorage.setItem(KEY, id);
}

export async function loadPendingRefillId() {
  return AsyncStorage.getItem(KEY);
}
