import AsyncStorage from '@react-native-async-storage/async-storage';

import { resolveApiCandidates } from './apiConfig';
import { getIsOnline, markTransportFailure, markTransportSuccess, probeConnectivity } from './connectivity';

function apiBase() {
  const candidates = resolveApiCandidates();
  if (!candidates.length) throw new Error('API base URL is not configured');
  return candidates[0];
}

const INDEX_KEY = 'hera.scanner.offlineIndex.v1';
const QUEUE_KEY_PREFIX = 'hera.scanner.offlineQueue.';
const SYNC_META_KEY = 'hera.scanner.syncMeta.v1';

export type OfflineIndexItem = {
  barcode: string;
  medicineId: string | null;
  canonicalName: string;
  name: string;
  brand: string;
  genericName: string;
  strength: string;
  dosageForm: string;
  unitLabel: string;
  productId: string | null;
  storeId: string | null;
  verificationStatus: string;
  lastVerifiedAt: string | null;
  sourceName: string | null;
  cachedAt: string;
};

export type OfflineIndexPayload = {
  generatedAt: string;
  itemCount: number;
  disclaimer: string;
  offlineOcrAvailable: boolean;
  offlineOcrNote: string;
  items: OfflineIndexItem[];
  downloadedAt?: string;
};

export type OfflineQueueItem = {
  clientId: string;
  method: 'barcode' | 'ocr' | 'manual' | 'vision';
  status: 'exact' | 'possible' | 'unidentified' | 'pending_review' | 'failed';
  barcode?: string | null;
  queryText?: string;
  matchLabel?: string;
  productId?: string | null;
  medicineId?: string | null;
  storeId?: string | null;
  createdAt: string;
  meta?: Record<string, unknown>;
};

export type OfflineLookupResult = {
  mode:
    | 'offline_cached'
    | 'offline_identity_only'
    | 'offline_no_match'
    | 'offline_not_verified'
    | 'online_verified';
  matchStatus: 'exact' | 'unidentified';
  matchLabel: string;
  item: OfflineIndexItem | null;
  disclaimer: string;
  lastSyncedAt: string | null;
  stockPriceCurrent: false;
};

function queueKey(customerId: string) {
  return `${QUEUE_KEY_PREFIX}${customerId}`;
}

export function makeClientId(prefix = 'scan') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export async function loadOfflineIndex(): Promise<OfflineIndexPayload | null> {
  try {
    const raw = await AsyncStorage.getItem(INDEX_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as OfflineIndexPayload;
  } catch {
    return null;
  }
}

export async function saveOfflineIndex(payload: OfflineIndexPayload) {
  const next = { ...payload, downloadedAt: new Date().toISOString() };
  await AsyncStorage.setItem(INDEX_KEY, JSON.stringify(next));
  await AsyncStorage.setItem(
    SYNC_META_KEY,
    JSON.stringify({ lastSyncedAt: next.downloadedAt, itemCount: next.itemCount }),
  );
  return next;
}

export async function getLastCatalogSyncAt(): Promise<string | null> {
  try {
    const raw = await AsyncStorage.getItem(SYNC_META_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { lastSyncedAt?: string };
    return parsed.lastSyncedAt || null;
  } catch {
    return null;
  }
}

export async function refreshOfflineIndex(storeId?: string, token?: string | null) {
  const base = apiBase();
  const online = await probeConnectivity(base);
  if (!online) throw new Error('Offline — cannot refresh catalog index');
  const params = new URLSearchParams();
  if (storeId) params.set('storeId', storeId);
  params.set('limit', '2000');
  const response = await fetch(`${base}/catalog/offline-index?${params}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });
  if (!response.ok) throw new Error('Could not download offline catalog index');
  const payload = (await response.json()) as OfflineIndexPayload;
  markTransportSuccess();
  return saveOfflineIndex(payload);
}

export async function lookupOfflineBarcode(code: string): Promise<OfflineLookupResult> {
  const barcode = code.trim();
  const index = await loadOfflineIndex();
  const lastSyncedAt = (await getLastCatalogSyncAt()) || index?.downloadedAt || null;
  const disclaimer =
    index?.disclaimer ||
    'Offline identity only. Stock, price, availability, and interactions are not current.';
  if (!index) {
    return {
      mode: 'offline_no_match',
      matchStatus: 'unidentified',
      matchLabel: 'No local catalog cache. Connect once to download medicine identities.',
      item: null,
      disclaimer,
      lastSyncedAt,
      stockPriceCurrent: false,
    };
  }
  const item = index.items.find((row) => row.barcode === barcode) || null;
  if (!item) {
    return {
      mode: 'offline_no_match',
      matchStatus: 'unidentified',
      matchLabel: 'No local match for this barcode',
      item: null,
      disclaimer,
      lastSyncedAt,
      stockPriceCurrent: false,
    };
  }
  const verified = item.verificationStatus === 'verified';
  return {
    mode: verified ? 'offline_cached' : 'offline_not_verified',
    matchStatus: 'exact',
    matchLabel: verified
      ? 'Offline — cached identity match (not live-verified now)'
      : 'Offline — identity found but not verified',
    item,
    disclaimer,
    lastSyncedAt,
    stockPriceCurrent: false,
  };
}

export async function enqueueOfflineScan(customerId: string, item: OfflineQueueItem) {
  const key = queueKey(customerId);
  const existing = await loadOfflineQueue(customerId);
  if (existing.some((row) => row.clientId === item.clientId)) return existing;
  const next = [...existing, item].slice(-100);
  await AsyncStorage.setItem(key, JSON.stringify(next));
  return next;
}

export async function loadOfflineQueue(customerId: string): Promise<OfflineQueueItem[]> {
  try {
    const raw = await AsyncStorage.getItem(queueKey(customerId));
    if (!raw) return [];
    const parsed = JSON.parse(raw) as OfflineQueueItem[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function clearOfflineQueue(customerId: string) {
  await AsyncStorage.removeItem(queueKey(customerId));
}

export async function syncOfflineQueue(input: {
  customerId: string;
  token: string;
}): Promise<{ synced: number; remaining: number }> {
  const base = apiBase();
  const online = getIsOnline() || (await probeConnectivity(base));
  if (!online) return { synced: 0, remaining: (await loadOfflineQueue(input.customerId)).length };

  const queue = await loadOfflineQueue(input.customerId);
  if (!queue.length) return { synced: 0, remaining: 0 };

  try {
    const response = await fetch(`${base}/scan-history/sync`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${input.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ items: queue }),
    });
    if (response.status === 401) {
      // Session expired — keep queue for after re-login (same account).
      return { synced: 0, remaining: queue.length };
    }
    if (!response.ok) {
      markTransportFailure();
      return { synced: 0, remaining: queue.length };
    }
    markTransportSuccess();
    await clearOfflineQueue(input.customerId);
    return { synced: queue.length, remaining: 0 };
  } catch {
    markTransportFailure();
    return { synced: 0, remaining: queue.length };
  }
}

/** Clear account-scoped offline queues. Shared catalog index is device-level and kept. */
export async function clearAccountOfflineData(customerId?: string | null) {
  if (customerId) await clearOfflineQueue(customerId);
}

export function offlineModeLabel(mode: OfflineLookupResult['mode']) {
  switch (mode) {
    case 'offline_cached':
      return 'scan.offlineCached';
    case 'offline_identity_only':
      return 'scan.offlineIdentityOnly';
    case 'offline_no_match':
      return 'scan.offlineNoMatch';
    case 'offline_not_verified':
      return 'scan.offlineNotVerified';
    case 'online_verified':
      return 'scan.onlineVerified';
    default:
      return 'match.default';
  }
}
