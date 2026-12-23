import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import * as Keychain from 'react-native-keychain';

import { PRODUCT_IMAGES } from '../data/products';
import {
  RELEASE_API_CONFIG_HELP,
  isReleaseApiUnconfigured,
  resolveApiCandidates,
} from './apiConfig';
import type {
  Address,
  AddressInput,
  AiChatResponse,
  AppNotification,
  GeocodedPlace,
  MobileConfig,
  BuyAgainResult,
  OrderChatMessage,
  PharmacistChatMessage,
  PharmacistThread,
  Pharmacy,
  Prescription,
  Product,
  PromoInfo,
  Reminder,
  SearchSuggestion,
  StoreAvailability,
  StoreReview,
} from '../types';

function apiCandidates() {
  return resolveApiCandidates();
}

export let API_BASE: string = apiCandidates()[0] ?? '';

export { PRODUCTION_API_BASE_URL, DEV_LAN_API_BASE_URL, isReleaseApiUnconfigured, RELEASE_API_CONFIG_HELP } from './apiConfig';

let token = '';
const CUSTOMER_TOKEN_SERVICE = 'hera.pharmacy.customer-auth';
/** Legacy AsyncStorage key used by remote session helpers before Keychain. */
const LEGACY_TOKEN_KEY = 'hera.customer.token';

type SessionInvalidatedListener = () => void;
let sessionInvalidatedListener: SessionInvalidatedListener | null = null;

/** AppContext registers this so a mid-session 401 flips React authState to signedOut. */
export function setSessionInvalidatedListener(listener: SessionInvalidatedListener | null) {
  sessionInvalidatedListener = listener;
}

function notifySessionInvalidated() {
  try {
    sessionInvalidatedListener?.();
  } catch {
    // Listener failures must not mask the original 401.
  }
}

function customerTokenSetOptions() {
  return Platform.OS === 'android'
    ? {
        service: CUSTOMER_TOKEN_SERVICE,
        storage: Keychain.STORAGE_TYPE.AES_GCM_NO_AUTH,
      }
    : { service: CUSTOMER_TOKEN_SERVICE };
}

function isTransportFailure(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  const message = error.message.toLowerCase();
  return (
    message.includes('network request failed') ||
    message.includes('failed to connect') ||
    message.includes('network error') ||
    message.includes('api timeout') ||
    message.includes('the internet connection appears to be offline')
  );
}

const TONES = ['blue', 'pink', 'mint', 'lavender'] as const;
const BOTTLES = ['#5EC8C0', '#F48FB1', '#81C784', '#B39DDB'];
const IMAGES: Record<string, number> = {
  'HER-CAL-090': PRODUCT_IMAGES.calcium,
  'HER-WMV-060': PRODUCT_IMAGES.multi,
  'HER-YAK-020': PRODUCT_IMAGES.yakapsule,
  'HER-IMC-060': PRODUCT_IMAGES.immune,
  'HER-LOR-030': PRODUCT_IMAGES.yakapsule,
};

export type CatalogProduct = {
  id: string;
  storeId: string;
  storeName: string;
  sku: string;
  name: string;
  brand: string;
  genericName?: string;
  strength?: string;
  price: number;
  unitLabel: string;
  description: string;
  category: string;
  imageUrl?: string;
  inStock: boolean;
  stock: number;
  rxRequired: boolean;
  batch?: string;
  expiry?: string;
  expired?: boolean;
};

export type ChargeQuote = {
  productSubtotal: number;
  deliveryCharge: number;
  serviceCharge: number;
  bfpCharge: number;
  discount?: number;
  promoCode?: string | null;
  total: number;
  etaMinutes?: number;
  storeName?: string;
  storeAddress?: string;
  openUntil?: string;
  requiresPrescription?: boolean;
};

export type ApiError = Error & { code?: string; status?: number };

export type ProfileUser = {
  id: string;
  name: string;
  email: string;
  phone: string;
  city: string;
  role: string;
  dateOfBirth?: string;
  gender?: string;
  allergies?: string;
  profilePhoto?: string | null;
};

export type ProfileUpdateInput = {
  name: string;
  email: string;
  phone: string;
  city: string;
  dateOfBirth: string;
  gender: string;
  allergies: string;
};

async function fetchOnce(
  base: string,
  path: string,
  init: RequestInit,
  headers: Headers,
  timeoutMs = 20000,
) {
  const timeout = new Promise<never>((_, reject) => {
    setTimeout(() => reject(new Error(`API timeout (${base}${path})`)), timeoutMs);
  });
  return (await Promise.race([
    fetch(`${base}${path}`, { ...init, headers }),
    timeout,
  ])) as Response;
}

function isMultipartBody(body: RequestInit['body']) {
  if (!body) return false;
  if (typeof FormData !== 'undefined' && body instanceof FormData) return true;
  return typeof body === 'object' && '_parts' in (body as object);
}

async function request(path: string, init: RequestInit = {}, timeoutMs = 20000) {
  const headers = new Headers(init.headers);
  const requestToken = token;
  if (init.body && !isMultipartBody(init.body) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (requestToken) headers.set('Authorization', `Bearer ${requestToken}`);

  const candidates = apiCandidates();
  if (candidates.length === 0 || isReleaseApiUnconfigured()) {
    const error = new Error(RELEASE_API_CONFIG_HELP) as ApiError;
    error.code = 'API_BASE_UNCONFIGURED';
    throw error;
  }
  const bases = [API_BASE, ...candidates.filter((candidate) => candidate !== API_BASE)].filter(Boolean);
  let lastError: unknown;

  for (const base of bases) {
    try {
      const response = await fetchOnce(base, path, init, headers, timeoutMs);
      if (!response.ok) {
        let message = `Request failed (${response.status})`;
        let code: string | undefined;
        let parsedJson = false;
        try {
          const payload = (await response.json()) as { message?: string; code?: string };
          parsedJson = true;
          if (payload.message) message = payload.message;
          code = payload.code;
        } catch {
          message = `Request failed (${response.status})`;
        }
        // Production or a stale host can answer unmatched routes with an HTML 404.
        // Try the next API candidate instead of surfacing "Request failed (404)".
        if (response.status === 404 && !parsedJson && bases.indexOf(base) < bases.length - 1) {
          lastError = new Error(message);
          continue;
        }
        API_BASE = base;
        const error = new Error(message) as ApiError;
        error.status = response.status;
        error.code = code;
        if (response.status === 401 && requestToken && token === requestToken) {
          await clearCustomerSession();
          notifySessionInvalidated();
        }
        throw error;
      }
      API_BASE = base;
      if (response.status === 204) return null;
      return response.json();
    } catch (error) {
      // Auth/validation errors must surface; only rotate hosts on transport failures.
      if (error instanceof Error && 'status' in error) throw error;
      lastError = error;
      if (!isTransportFailure(error)) throw error;
    }
  }

  throw lastError instanceof Error ? lastError : new Error('Network request failed');
}

export type AuthCredentials = {
  email: string;
  password: string;
};

export type RegisterCustomerInput = {
  name: string;
  email: string;
  password: string;
  phone?: string;
  city?: string;
  dateOfBirth?: string;
  gender?: string;
  allergies?: string;
  street?: string;
  subCity?: string;
  state?: string;
  country?: string;
  postalCode?: string;
};

export type AuthSession = {
  token: string;
  user: ProfileUser;
};

function toAuthSession(payload: {
  token: string;
  user: {
    id: string;
    name: string;
    email: string;
    phone?: string | null;
    city?: string | null;
    role?: string;
  };
}): AuthSession {
  return {
    token: payload.token,
    user: {
      id: payload.user.id,
      name: payload.user.name,
      email: payload.user.email,
      phone: payload.user.phone ?? '',
      city: payload.user.city ?? '',
      role: payload.user.role ?? '',
    },
  };
}

export async function loginCustomer(input: AuthCredentials): Promise<AuthSession> {
  // Clear any stale bearer token before login so Authorization is not sent.
  const previous = token;
  token = '';
  try {
    const payload = (await request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({
        email: input.email.trim().toLowerCase(),
        password: input.password,
      }),
    })) as {
      token: string;
      user: {
        id: string;
        name: string;
        email: string;
        phone?: string | null;
        city?: string | null;
        role?: string;
      };
    };
    const session = toAuthSession(payload);
    return session;
  } catch (error) {
    token = previous;
    throw error;
  }
}

export async function registerCustomer(input: RegisterCustomerInput): Promise<AuthSession> {
  const previous = token;
  token = '';
  try {
    const payload = (await request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        name: input.name.trim(),
        email: input.email.trim().toLowerCase(),
        password: input.password,
        phone: input.phone?.trim() || undefined,
        city: input.city?.trim() || undefined,
        dateOfBirth: input.dateOfBirth?.trim() || undefined,
        gender: input.gender?.trim() || undefined,
        allergies: input.allergies?.trim() || undefined,
        street: input.street?.trim() || undefined,
        subCity: input.subCity?.trim() || undefined,
        state: input.state?.trim() || undefined,
        country: input.country?.trim() || undefined,
        postalCode: input.postalCode?.trim() || undefined,
      }),
    })) as {
      token: string;
      user: {
        id: string;
        name: string;
        email: string;
        phone?: string | null;
        city?: string | null;
        role?: string;
      };
    };
    const session = toAuthSession(payload);
    return session;
  } catch (error) {
    token = previous;
    throw error;
  }
}

export async function persistCustomerSession(sessionToken: string): Promise<void> {
  token = '';
  try {
    const stored = await Keychain.setGenericPassword(
      'customer',
      sessionToken,
      customerTokenSetOptions(),
    );
    if (!stored) throw new Error('Secure storage did not confirm the write');
    token = sessionToken;
  } catch {
    token = '';
    try {
      await Keychain.resetGenericPassword({ service: CUSTOMER_TOKEN_SERVICE });
    } catch {
      console.warn('Could not remove a stale secure customer session after a storage error.');
    }
    console.warn('Could not securely save the customer session.');
    throw new Error('Could not securely save your session. Please try again.');
  }
}

export async function restoreCustomerSession(): Promise<boolean> {
  token = '';
  try {
    const credentials = await Keychain.getGenericPassword({
      service: CUSTOMER_TOKEN_SERVICE,
    });
    if (credentials) {
      token = credentials.password;
      try {
        await AsyncStorage.removeItem(LEGACY_TOKEN_KEY);
      } catch {
        // ignore legacy cleanup failures
      }
      return true;
    }
  } catch {
    token = '';
    console.warn('Could not restore the secure customer session.');
  }

  // Migrate a legacy AsyncStorage token into Keychain once.
  try {
    const legacy = (await AsyncStorage.getItem(LEGACY_TOKEN_KEY)) ?? '';
    if (!legacy) return false;
    await persistCustomerSession(legacy);
    await AsyncStorage.removeItem(LEGACY_TOKEN_KEY);
    return true;
  } catch {
    token = '';
    return false;
  }
}

export async function clearCustomerSession(): Promise<void> {
  token = '';
  try {
    await Keychain.resetGenericPassword({ service: CUSTOMER_TOKEN_SERVICE });
  } catch {
    console.warn('Could not clear the secure customer session.');
  }
  try {
    await AsyncStorage.removeItem(LEGACY_TOKEN_KEY);
  } catch {
    // ignore legacy cleanup failures
  }
}

export function hasCustomerSession() {
  return Boolean(token);
}

export function getCustomerToken() {
  return token;
}

/** Load a private authenticated image as a data URI for <Image source={{ uri }}>. */
export async function loadAuthenticatedDataUri(path: string, familyMemberId?: string): Promise<string> {
  const headers = new Headers();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const requestPath = familyMemberId
    ? `${path}${path.includes('?') ? '&' : '?'}familyMemberId=${encodeURIComponent(familyMemberId)}`
    : path;
  const candidates = apiCandidates();
  if (candidates.length === 0 || isReleaseApiUnconfigured()) {
    const error = new Error(RELEASE_API_CONFIG_HELP) as ApiError;
    error.code = 'API_BASE_UNCONFIGURED';
    throw error;
  }
  const bases = [API_BASE, ...candidates.filter((candidate) => candidate !== API_BASE)].filter(Boolean);
  let lastError: unknown;
  for (const base of bases) {
    try {
      const response = await fetchOnce(base, requestPath, {}, headers, 20000);
      API_BASE = base;
      if (!response.ok) {
        throw Object.assign(new Error(`Request failed (${response.status})`), {
          status: response.status,
        });
      }
      const contentType = response.headers.get('content-type') || 'image/jpeg';
      const buffer = await response.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
      let base64 = '';
      for (let i = 0; i < bytes.length; i += 3) {
        const a = bytes[i]!;
        const b = i + 1 < bytes.length ? bytes[i + 1]! : 0;
        const c = i + 2 < bytes.length ? bytes[i + 2]! : 0;
        const triplet = (a << 16) | (b << 8) | c;
        base64 += alphabet[(triplet >> 18) & 63];
        base64 += alphabet[(triplet >> 12) & 63];
        base64 += i + 1 < bytes.length ? alphabet[(triplet >> 6) & 63] : '=';
        base64 += i + 2 < bytes.length ? alphabet[triplet & 63] : '=';
      }
      return `data:${contentType};base64,${base64}`;
    } catch (error) {
      if (error instanceof Error && 'status' in error) throw error;
      lastError = error;
      if (!isTransportFailure(error)) throw error;
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Network request failed');
}

export async function loadProfile() {
  const payload = (await request('/auth/me')) as { user: ProfileUser };
  return payload.user;
}

export async function updateCustomerProfile(input: ProfileUpdateInput) {
  const payload = (await request('/auth/me', {
    method: 'PATCH',
    body: JSON.stringify(input),
  })) as { user: ProfileUser };
  return payload.user;
}

export async function forgotPassword(email: string) {
  return request('/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ email: email.trim().toLowerCase() }),
  }) as Promise<{ ok: true; message: string; expiresInMinutes?: number; devCode?: string }>;
}

export async function resetPassword(input: { email: string; code: string; password: string }) {
  return request('/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify({
      email: input.email.trim().toLowerCase(),
      code: input.code.trim(),
      password: input.password,
    }),
  }) as Promise<{ ok: true; message: string }>;
}

export async function changePassword(input: { currentPassword: string; newPassword: string }) {
  return request('/auth/change-password', {
    method: 'POST',
    body: JSON.stringify(input),
  }) as Promise<{ ok: true; message: string }>;
}

export async function oauthCustomer(input: {
  provider: 'google' | 'apple';
  providerAccountId: string;
  email?: string;
  name?: string;
  idToken: string;
  storeId?: string | null;
}) {
  const previous = token;
  token = '';
  try {
    const payload = (await request('/auth/oauth', {
      method: 'POST',
      body: JSON.stringify({
        ...input,
        storeId: input.storeId || undefined,
      }),
    })) as {
      token: string;
      user: ProfileUser;
    };
    await persistCustomerSession(payload.token);
    return payload;
  } catch (error) {
    token = previous;
    throw error;
  }
}

export async function loadCatalog(query?: {
  q?: string;
  storeId?: string;
  category?: string;
  brand?: string;
  companyId?: string;
  strength?: string;
  inStock?: boolean;
}) {
  const params = new URLSearchParams();
  if (query?.q) params.set('q', query.q);
  if (query?.storeId) params.set('storeId', query.storeId);
  if (query?.category) params.set('category', query.category);
  if (query?.brand) params.set('brand', query.brand);
  if (query?.companyId) params.set('companyId', query.companyId);
  if (query?.strength) params.set('strength', query.strength);
  if (query?.inStock != null) params.set('inStock', String(query.inStock));
  const suffix = params.toString() ? `?${params}` : '';
  const payload = (await request(`/catalog/products${suffix}`)) as { products: CatalogProduct[] };
  return payload.products.map(toProduct);
}

export async function loadSuggestions(q: string): Promise<SearchSuggestion[]> {
  if (!q.trim()) return [];
  const params = new URLSearchParams({ q: q.trim() });
  const payload = (await request(`/catalog/suggest?${params}`)) as { suggestions: SearchSuggestion[] };
  return payload.suggestions;
}

export async function loadCategories(storeId?: string): Promise<string[]> {
  const suffix = storeId ? `?storeId=${encodeURIComponent(storeId)}` : '';
  const payload = (await request(`/catalog/categories${suffix}`)) as { categories: string[] };
  return payload.categories.filter(Boolean);
}

export async function loadStrengths(storeId?: string): Promise<string[]> {
  const params = new URLSearchParams();
  if (storeId) params.set('storeId', storeId);
  const suffix = params.toString() ? `?${params}` : '';
  const payload = (await request(`/catalog/strengths${suffix}`)) as { strengths: string[] };
  return payload.strengths.filter(Boolean);
}

export async function loadProduct(id: string): Promise<Product> {
  const payload = (await request(`/catalog/products/${encodeURIComponent(id)}`)) as { product: CatalogProduct };
  return toProduct(payload.product, 0);
}

export async function loadAvailability(id: string): Promise<{ sku: string; stores: StoreAvailability[] }> {
  return request(`/catalog/products/${encodeURIComponent(id)}/availability`) as Promise<{
    sku: string;
    stores: StoreAvailability[];
  }>;
}

export async function notifyBackInStock(productId: string) {
  return request(`/catalog/products/${encodeURIComponent(productId)}/notify`, {
    method: 'POST',
    body: '{}',
  }) as Promise<{ id: string; active: boolean }>;
}

export async function loadStores(query?: {
  addressId?: string;
  lat?: number;
  lng?: number;
  city?: string;
  country?: string;
  q?: string;
  sort?: 'auto' | 'distance' | 'name' | 'rating';
  openOnly?: boolean;
}): Promise<Pharmacy[]> {
  const params = new URLSearchParams();
  if (query?.addressId) params.set('addressId', query.addressId);
  if (query?.lat != null) params.set('lat', String(query.lat));
  if (query?.lng != null) params.set('lng', String(query.lng));
  if (query?.city) params.set('city', query.city);
  if (query?.country) params.set('country', query.country);
  if (query?.q) params.set('q', query.q);
  if (query?.sort) params.set('sort', query.sort);
  if (query?.openOnly) params.set('openOnly', '1');
  const suffix = params.toString() ? `?${params}` : '';
  const payload = (await request(`/catalog/stores${suffix}`)) as {
    stores: {
      id: string;
      name: string;
      address: string;
      openUntil: string;
      rating: number;
      pharmacist?: string;
    }[];
  };
  return payload.stores.map((store) => ({
    id: store.id,
    name: store.name,
    distance: 'Nearby',
    openUntil: store.openUntil,
    rating: store.rating,
    address: store.address,
    pharmacist: store.pharmacist,
  }));
}

export async function loadStore(
  storeId: string,
  query?: {
    addressId?: string;
    lat?: number;
    lng?: number;
    city?: string;
    country?: string;
  },
): Promise<Pharmacy> {
  const stores = await loadStores({ ...query });
  const store = stores.find((item) => item.id === storeId);
  if (!store) throw new Error('Pharmacy not found or unavailable');
  return store;
}

export async function loadReminders(familyMemberId?: string): Promise<Reminder[]> {
  const suffix = familyMemberId ? `?familyMemberId=${encodeURIComponent(familyMemberId)}` : '';
  const payload = (await request(`/reminders/mine${suffix}`)) as { reminders: Reminder[] };
  return payload.reminders;
}

export async function createReminder(input: {
  medicine: string;
  time: string;
  frequency: string;
  productId?: string;
  orderNumber?: string;
  familyMemberId?: string;
}) {
  const payload = (await request('/reminders', {
    method: 'POST',
    body: JSON.stringify(input),
  })) as { reminder: Reminder };
  return payload.reminder;
}

export async function updateReminder(
  id: string,
  patch: Partial<Pick<Reminder, 'medicine' | 'time' | 'frequency' | 'enabled' | 'productId' | 'orderNumber'>>,
) {
  const payload = (await request(`/reminders/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(patch),
  })) as { reminder: Reminder };
  return payload.reminder;
}

export async function toggleReminder(id: string) {
  return request(`/reminders/${id}/toggle`, { method: 'POST', body: '{}' }) as Promise<{ id: string; enabled: boolean }>;
}

export async function snoozeReminder(id: string, hours = 4) {
  const payload = (await request(`/reminders/${id}/snooze`, {
    method: 'POST',
    body: JSON.stringify({ hours }),
  })) as { reminder: Reminder };
  return payload.reminder;
}

export async function deleteReminder(id: string) {
  await request(`/reminders/${id}`, { method: 'DELETE' });
}

export async function loadMyOrders() {
  const payload = (await request('/orders/mine')) as {
    orders: {
      id: string;
      total: number;
      status: string;
      storeName: string;
      deliveryType: string;
      paymentLabel: string;
      createdAt: string;
      itemCount: number;
      items: {
        productId?: string | null;
        name: string;
        sku: string;
        unitPrice: number;
        quantity: number;
        lineTotal: number;
      }[];
    }[];
  };
  return payload.orders;
}

export async function submitOrderReview(
  orderNumber: string,
  input: { rating: number; comment: string },
) {
  const payload = (await request(`/reviews/orders/${encodeURIComponent(orderNumber)}`, {
    method: 'POST',
    body: JSON.stringify(input),
  })) as { review: StoreReview; storeRating: number };
  return payload;
}

export async function loadMyReviews(): Promise<StoreReview[]> {
  const payload = (await request('/reviews/mine')) as { reviews: StoreReview[] };
  return payload.reviews;
}

export async function buyAgain(orderNumber: string, storeId?: string, sku?: string) {
  return request('/orders/buy-again', {
    method: 'POST',
    body: JSON.stringify({ orderNumber, storeId, sku }),
  }) as Promise<BuyAgainResult>;
}

export async function createReorderReminder(input: {
  medicine: string;
  productId?: string;
  orderNumber?: string;
  intervalDays: number;
  dueAt: string;
  familyMemberId?: string;
}) {
  const payload = (await request('/reminders/reorder', {
    method: 'POST',
    body: JSON.stringify(input),
  })) as { reminder: Reminder };
  return payload.reminder;
}

export async function completeReminder(id: string) {
  const payload = (await request(`/reminders/${encodeURIComponent(id)}/complete`, {
    method: 'POST',
    body: '{}',
  })) as { reminder: Reminder };
  return payload.reminder;
}

export async function loadReminderPreferences() {
  return request('/reminders/preferences') as Promise<{ reorderRemindersEnabled: boolean }>;
}

export async function updateReminderPreferences(input: { reorderRemindersEnabled: boolean }) {
  return request('/reminders/preferences', {
    method: 'PATCH',
    body: JSON.stringify(input),
  }) as Promise<{ reorderRemindersEnabled: boolean }>;
}

export async function loadReceipt(number: string) {
  return request(`/orders/${encodeURIComponent(number)}/receipt`) as Promise<{
    id: string;
    html: string;
    text?: string;
    total: number;
    combinedTotal?: number;
    paymentStatus?: string;
    paymentLabel?: string;
    storeName?: string;
    storeAddress?: string;
    addressLine?: string;
    recipientName?: string | null;
    recipientPhone?: string | null;
    deliveryType?: string;
    status?: string;
    createdAt?: string;
    productSubtotal: number;
    deliveryCharge: number;
    serviceCharge: number;
    bfpCharge: number;
    discount: number;
    items: { name: string; quantity: number; unitPrice: number; lineTotal: number }[];
    relatedOrders?: {
      id: string;
      storeName: string;
      total: number;
      paymentStatus?: string;
      items: { name: string; quantity: number; unitPrice: number; lineTotal: number }[];
    }[];
  }>;
}

export async function loadNotifications() {
  return request('/notifications/mine') as Promise<{ unreadCount: number; notifications: AppNotification[] }>;
}

export async function markNotificationsRead(ids?: string[], all?: boolean) {
  return request('/notifications/read', {
    method: 'POST',
    body: JSON.stringify(all ? { all: true } : { ids }),
  });
}

export type NotificationPreferences = {
  orders: boolean;
  payments: boolean;
  prescriptions: boolean;
  cabinet: boolean;
  reminders: boolean;
  scannerAssistance: boolean;
  scannerReports: boolean;
  scannerReviews: boolean;
  family: boolean;
  subscriptions: boolean;
  store: boolean;
  account: boolean;
};

export async function loadNotificationPreferences() {
  return request('/notifications/preferences') as Promise<{
    preferredLanguage: string;
    preferences: NotificationPreferences;
    push: { customerFcmConfigured: boolean; note: string };
  }>;
}

export async function saveNotificationPreferences(preferences: Partial<NotificationPreferences>) {
  return request('/notifications/preferences', {
    method: 'PATCH',
    body: JSON.stringify({ preferences }),
  }) as Promise<{ preferredLanguage: string; preferences: NotificationPreferences }>;
}

export async function registerPushToken(token: string, platform: 'android' | 'ios' = 'android') {
  return request('/notifications/push-token', {
    method: 'POST',
    body: JSON.stringify({ token, platform }),
  });
}

export async function removePushToken(token?: string) {
  return request('/notifications/push-token', {
    method: 'DELETE',
    body: JSON.stringify(token ? { token } : {}),
  });
}

export async function loadPrescriptions(familyMemberId?: string): Promise<Prescription[]> {
  const suffix = familyMemberId ? `?familyMemberId=${encodeURIComponent(familyMemberId)}` : '';
  const payload = (await request(`/prescriptions/mine${suffix}`)) as { prescriptions: Prescription[] };
  return payload.prescriptions;
}

export async function submitPrescription(input: {
  storeId: string;
  uploadType?: 'medicine_packaging' | 'prescription';
  scannedText?: string;
  customerNote?: string;
  medicineName?: string;
  linkedProductId?: string;
  detectedDetails?: import('../types').DetectedMedicine;
  imageUri: string;
  fileName?: string;
  mimeType?: string;
}) {
  const form = new FormData();
  form.append('storeId', input.storeId);
  form.append('uploadType', input.uploadType || 'prescription');
  if (input.scannedText) form.append('scannedText', input.scannedText);
  if (input.customerNote) form.append('customerNote', input.customerNote);
  if (input.medicineName) form.append('medicineName', input.medicineName);
  if (input.linkedProductId) form.append('linkedProductId', input.linkedProductId);
  if (input.detectedDetails) form.append('detectedDetails', JSON.stringify(input.detectedDetails));
  form.append('image', {
    uri: input.imageUri,
    name: input.fileName || 'prescription.jpg',
    type: input.mimeType || 'image/jpeg',
  } as unknown as Blob);
  const payload = (await request('/prescriptions', { method: 'POST', body: form })) as {
    prescription: Prescription;
  };
  return payload.prescription;
}

export async function replacePrescriptionImage(
  number: string,
  input: {
    imageUri: string;
    scannedText?: string;
    detectedDetails?: import('../types').DetectedMedicine;
  },
) {
  const form = new FormData();
  if (input.scannedText) form.append('scannedText', input.scannedText);
  if (input.detectedDetails) form.append('detectedDetails', JSON.stringify(input.detectedDetails));
  form.append('image', {
    uri: input.imageUri,
    name: 'prescription.jpg',
    type: 'image/jpeg',
  } as unknown as Blob);
  const payload = (await request(`/prescriptions/${encodeURIComponent(number)}/replace-image`, {
    method: 'POST',
    body: form,
  })) as { prescription: Prescription };
  return payload.prescription;
}

export async function loadMobileConfig(): Promise<{ config: MobileConfig; promos: PromoInfo[] }> {
  return request('/catalog/mobile-config') as Promise<{ config: MobileConfig; promos: PromoInfo[] }>;
}

export async function validatePromo(code: string): Promise<PromoInfo> {
  const params = new URLSearchParams({ code: code.trim() });
  return request(`/catalog/promos/validate?${params}`) as Promise<PromoInfo>;
}

function mapAddress(item: Address): Address {
  return {
    id: item.id,
    label: item.label,
    line: item.line,
    street: item.street ?? '',
    subCity: item.subCity ?? '',
    city: item.city ?? '',
    state: item.state ?? '',
    country: item.country ?? '',
    postalCode: item.postalCode ?? '',
    landmark: item.landmark ?? '',
    phone: item.phone ?? '',
    latitude: item.latitude ?? null,
    longitude: item.longitude ?? null,
    isDefault: Boolean(item.isDefault),
  };
}

export async function loadMyFavorites(): Promise<{
  productIds: string[];
  favorites: Array<{
    id: string;
    productId: string;
    createdAt: string;
    product: {
      id: string;
      name: string;
      brand: string;
      price: number;
      stock: number;
      imageUrl?: string | null;
      rxRequired: boolean;
      inStock: boolean;
      storeId: string;
      storeName: string;
      available: boolean;
    };
  }>;
}> {
  return request('/favorites/mine') as Promise<{
    productIds: string[];
    favorites: Array<{
      id: string;
      productId: string;
      createdAt: string;
      product: {
        id: string;
        name: string;
        brand: string;
        price: number;
        stock: number;
        imageUrl?: string | null;
        rxRequired: boolean;
        inStock: boolean;
        storeId: string;
        storeName: string;
        available: boolean;
      };
    }>;
  }>;
}

export async function addFavorite(productId: string) {
  return request('/favorites', {
    method: 'POST',
    body: JSON.stringify({ productId }),
  }) as Promise<{ productId: string }>;
}

export async function removeFavorite(productId: string) {
  await request(`/favorites/${encodeURIComponent(productId)}`, { method: 'DELETE' });
}

export async function loadMyAddresses(): Promise<Address[]> {
  const payload = (await request('/addresses/mine')) as { addresses: Address[] };
  return payload.addresses.map(mapAddress);
}

export async function createAddress(input: AddressInput): Promise<Address> {
  const created = (await request('/addresses', {
    method: 'POST',
    body: JSON.stringify(input),
  })) as Address;
  return mapAddress(created);
}

export async function updateAddress(id: string, input: Partial<AddressInput>): Promise<Address> {
  const updated = (await request(`/addresses/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  })) as Address;
  return mapAddress(updated);
}

export async function deleteAddress(id: string) {
  await request(`/addresses/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function searchAddresses(q: string): Promise<GeocodedPlace[]> {
  const query = q.trim();
  if (query.length < 2) return [];
  const params = new URLSearchParams({ q: query });
  const payload = (await request(`/addresses/search?${params}`)) as { places: GeocodedPlace[] };
  return payload.places ?? [];
}

export async function reverseGeocodeAddress(lat: number, lng: number): Promise<GeocodedPlace | null> {
  const params = new URLSearchParams({
    lat: String(lat),
    lng: String(lng),
  });
  const payload = (await request(`/addresses/reverse?${params}`)) as { place: GeocodedPlace | null };
  return payload.place ?? null;
}

export async function loadPharmacistThread(storeId?: string) {
  const params = new URLSearchParams();
  if (storeId) params.set('storeId', storeId);
  const suffix = params.toString() ? `?${params}` : '';
  return request(`/messages/mine${suffix}`) as Promise<{
    thread: PharmacistThread;
    messages: PharmacistChatMessage[];
  }>;
}

export async function loadPharmacistMessages(after?: string, storeId?: string) {
  const params = new URLSearchParams();
  if (after) params.set('after', after);
  if (storeId) params.set('storeId', storeId);
  const suffix = params.toString() ? `?${params}` : '';
  return request(`/messages/mine/messages${suffix}`) as Promise<{
    threadId: string;
    storeId?: string | null;
    store?: PharmacistThread['store'];
    messages: PharmacistChatMessage[];
  }>;
}

export async function sendPharmacistMessage(text: string, storeId?: string) {
  const payload = (await request('/messages/mine/messages', {
    method: 'POST',
    body: JSON.stringify({ text, storeId }),
  })) as { message: PharmacistChatMessage };
  return payload.message;
}

export async function chatWithHeraAi(input: { message: string; storeId?: string; history?: Array<{ role: 'user' | 'assistant'; text: string }> }) {
  return request('/ai/chat', {
    method: 'POST',
    body: JSON.stringify(input),
  }) as Promise<AiChatResponse>;
}

export async function loadOrderByNumber(number: string) {
  return request(`/orders/${encodeURIComponent(number)}`) as Promise<{
    id: string;
    status: string;
    paymentStatus?: string;
    total: number;
    discount: number;
    deliveryType: 'standard' | 'express' | 'pickup';
    paymentLabel: string;
    addressLine: string;
    storeName: string;
    storeAddress?: string;
    openUntil?: string;
    createdAt: string;
    productSubtotal: number;
    deliveryCharge: number;
    serviceCharge: number;
    bfpCharge: number;
    itemCount: number;
    riderName?: string | null;
    riderPhone?: string | null;
    waitingForRider?: boolean;
    deliveryDistanceKm?: number | null;
    activities?: { label: string; detail: string; actor: string; at: string }[];
    items?: {
      productId?: string | null;
      name: string;
      sku: string;
      unitPrice: number;
      quantity: number;
      lineTotal: number;
    }[];
    steps: { id: string; title: string; completed: boolean; timeLabel?: string }[];
  }>;
}

export type MedicineAlternative = CatalogProduct & {
  matchTier?: 'exact' | 'same_strength' | 'same_form' | 'formula_only';
  matchLabel?: string;
};

export type ScanIdentifyResult = {
  identified: {
    product: CatalogProduct;
    formulaVerified: boolean;
    formula: string;
    strength: string;
    dosageForm: string;
  } | null;
  alternatives: MedicineAlternative[];
  exactAlternatives: MedicineAlternative[];
  relatedAlternatives: MedicineAlternative[];
  formulaVerified: boolean;
  message: string;
  safetyNote: string;
  queryUsed: string;
  matchStatus?: ScanMatchStatus;
  matchLabel?: string;
  exactMatch?: CatalogProduct | MedicineAlternative | null;
  possibleMatches?: Array<{
    matchLabel: string;
    reasons: string[];
    product: CatalogProduct | MedicineAlternative;
    isExactSubstitute?: boolean;
  }>;
  extractedFields?: ExtractedMedicineFields;
  pendingMedicine?: { id: string; status: string; verified: boolean } | null;
  availability?: {
    selectedStore: {
      productId: string;
      storeId: string;
      storeName: string;
      price: number;
      stock: number;
      inStock: boolean;
      selected: boolean;
    } | null;
    otherStores: Array<{
      productId: string;
      storeId: string;
      storeName: string;
      price: number;
      stock: number;
      inStock: boolean;
      selected: boolean;
    }>;
  } | null;
  verificationStatus?: string;
  visionAvailable?: boolean;
  visionUnavailableReason?: string | null;
  needsAssistanceRecommended?: boolean;
  ai?: {
    status?: string;
    ok?: boolean;
    provider?: string;
    model?: string;
    confidenceLevel?: 'high' | 'medium' | 'low';
    confidenceScore?: number;
    uncertainFields?: string[];
    uncertaintyReason?: string;
    expiryDate?: string | null;
    batchNumber?: string | null;
    barcode?: string | null;
    errorCode?: string | null;
    errorMessage?: string | null;
  } | null;
  ocrText?: string;
  safety?: MedicineSafetyBundle | null;
};

export async function identifyScannedMedicine(input: {
  productId?: string;
  query?: string;
  scannedText?: string;
  storeId?: string;
  preferExact?: boolean;
}): Promise<ScanIdentifyResult> {
  return request('/catalog/scan/identify', {
    method: 'POST',
    body: JSON.stringify(input),
  }) as Promise<ScanIdentifyResult>;
}

export type ScanAnalyzeResult = ScanIdentifyResult & {
  ocr: {
    text: string;
    medicineHint: string;
    confidence: number | null;
  };
};

/** Upload a captured/gallery image for OCR + same-formula identify (no placeholder text). */
export async function analyzeScannedImage(input: {
  imageUri: string;
  fileName?: string;
  mimeType?: string;
  storeId?: string;
}): Promise<ScanAnalyzeResult> {
  const form = new FormData();
  form.append('image', {
    uri: input.imageUri,
    name: input.fileName || 'scan.jpg',
    type: input.mimeType || 'image/jpeg',
  } as unknown as Blob);
  if (input.storeId) form.append('storeId', input.storeId);
  return request(
    '/catalog/scan/analyze',
    {
      method: 'POST',
      body: form,
    },
    90000,
  ) as Promise<ScanAnalyzeResult>;
}

export async function ocrScannedImage(input: {
  imageUri: string;
  fileName?: string;
  mimeType?: string;
}): Promise<{ text: string; medicineHint: string; confidence: number | null }> {
  const form = new FormData();
  form.append('image', {
    uri: input.imageUri,
    name: input.fileName || 'scan.jpg',
    type: input.mimeType || 'image/jpeg',
  } as unknown as Blob);
  return request(
    '/catalog/scan/ocr',
    {
      method: 'POST',
      body: form,
    },
    90000,
  ) as Promise<{ text: string; medicineHint: string; confidence: number | null }>;
}

export async function loadMedicineAlternatives(
  productId: string,
  storeId?: string,
): Promise<ScanIdentifyResult> {
  const params = new URLSearchParams();
  if (storeId) params.set('storeId', storeId);
  const q = params.toString();
  return request(
    `/catalog/products/${encodeURIComponent(productId)}/alternatives${q ? `?${q}` : ''}`,
  ) as Promise<ScanIdentifyResult>;
}

function resolveMediaUrl(pathOrUrl: string): string {
  if (/^https?:\/\//i.test(pathOrUrl)) return pathOrUrl;
  const base = API_BASE.replace(/\/+$/, '');
  const path = pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`;
  return `${base}${path}`;
}

export function toProduct(raw: CatalogProduct, index = 0): Product {
  const remoteImage = raw.imageUrl ? { uri: resolveMediaUrl(raw.imageUrl) } : undefined;
  const localImage = IMAGES[raw.sku];
  return {
    id: raw.id,
    storeId: raw.storeId,
    storeName: raw.storeName,
    sku: raw.sku,
    name: raw.name,
    brand: raw.brand,
    genericName: raw.genericName,
    strength: raw.strength,
    price: raw.price,
    unitLabel: raw.unitLabel,
    packSize: raw.unitLabel,
    description: raw.description,
    longDescription: raw.description,
    category: raw.category,
    inStock: raw.inStock,
    stock: raw.stock,
    batch: raw.batch,
    expiry: raw.expiry,
    expired: raw.expired,
    rxRequired: raw.rxRequired,
    cardTone: TONES[index % TONES.length],
    bottleTone: BOTTLES[index % BOTTLES.length],
    // Prefer API media when present; keep bundled SKU photo as onError fallback only.
    image: remoteImage ?? localImage,
    imageFallback: remoteImage && localImage ? localImage : undefined,
  };
}

export function quoteOrder(input: {
  storeId: string;
  deliveryType: 'standard' | 'express' | 'pickup';
  addressId?: string;
  promoCode?: string;
  prescriptionNumber?: string;
  items: { productId: string; quantity: number }[];
}) {
  return request('/orders/quote', { method: 'POST', body: JSON.stringify(input) }) as Promise<ChargeQuote>;
}

export type SimulatedPaymentResult = {
  id: string;
  transactionId: string;
  amount: number;
  status: 'pending' | 'processing' | 'succeeded' | 'failed';
  failureMessage?: string;
  failureCode?: string;
  paymentLabel?: string;
  testMode?: boolean;
  reused?: boolean;
  cardBrand?: string;
  cardLast4?: string;
};

/** Alias retained for remote CardPaymentModal compatibility. */
export type SimulatedPayment = SimulatedPaymentResult;

export async function loadPublishedTestCards() {
  return request('/payments/test-cards') as Promise<{
    testMode: true;
    notice: string;
    cards: Array<{
      number: string;
      brand: string;
      outcome: 'succeeded' | 'failed';
      label: string;
      failureMessage?: string;
      expiryHint: string;
      cvvHint: string;
    }>;
  }>;
}

/** Alias retained for remote CardPaymentModal compatibility. */
export const loadTestCards = loadPublishedTestCards;

export async function simulateCardPayment(input: {
  amount: number;
  method: 'debit_card' | 'credit_card';
  cardholderName: string;
  cardNumber: string;
  expiry: string;
  cvv: string;
  idempotencyKey: string;
}) {
  return request('/payments/simulate', {
    method: 'POST',
    body: JSON.stringify(input),
  }) as Promise<SimulatedPaymentResult>;
}

export async function placeCustomerOrder(input: {
  storeId: string;
  deliveryType: 'standard' | 'express' | 'pickup';
  paymentLabel: string;
  paymentStatus?: 'paid' | 'unpaid';
  paymentTransactionId?: string;
  addressLine?: string;
  addressId?: string;
  promoCode?: string;
  prescriptionNumber?: string;
  items: { productId: string; quantity: number }[];
}) {
  const place = () =>
    request('/orders', { method: 'POST', body: JSON.stringify(input) }) as Promise<{
      id: string;
      total: number;
      itemCount: number;
      deliveryType: 'standard' | 'express' | 'pickup';
      paymentLabel: string;
      paymentStatus?: string;
      transactionId?: string | null;
      createdAt: string;
      productSubtotal: number;
      deliveryCharge: number;
      serviceCharge: number;
      bfpCharge: number;
      discount: number;
    }>;

  try {
    return await place();
  } catch (error) {
    const apiError = error as ApiError;
    const needsFreshSession =
      apiError.status === 401 ||
      /sign in again|sign in required/i.test(apiError.message || '');
    if (needsFreshSession) {
      await clearCustomerSession();
      notifySessionInvalidated();
      throw new Error('Sign in required. Please sign in again to place your order.') as ApiError;
    }
    throw error;
  }
}

export type OrderTrackingPayload = {
  orderNumber: string;
  status: string;
  deliveryType: string;
  addressLine: string;
  recipientName?: string | null;
  recipientPhone?: string | null;
  createdAt?: string;
  deliveredAt?: string | null;
  assignmentStatus?: 'assigned' | 'unassigned';
  activities?: Array<{ id: string; label: string; detail: string; at: string }>;
  rider: {
    id: string;
    name: string;
    phone: string;
    vehicle: string;
    profilePhoto?: string | null;
    latitude: number | null;
    longitude: number | null;
    recordedAt: string | null;
    stale: boolean;
    freshness?: 'fresh' | 'stale' | 'unavailable';
    ageMs?: number | null;
  } | null;
  store: {
    id: string;
    name: string;
    address: string;
    latitude: number | null;
    longitude: number | null;
  };
};

export async function loadOrderTracking(number: string) {
  return request(`/orders/${encodeURIComponent(number)}/tracking`) as Promise<OrderTrackingPayload>;
}

export type OrderMessagesPayload = {
  orderNumber: string;
  riderName: string | null;
  riderPhone: string | null;
  messages: OrderChatMessage[];
};

export async function loadOrderMessages(number: string) {
  return request(`/orders/${encodeURIComponent(number)}/messages`) as Promise<OrderMessagesPayload>;
}

export async function sendOrderMessage(number: string, body: string) {
  const payload = (await request(`/orders/${encodeURIComponent(number)}/messages`, {
    method: 'POST',
    body: JSON.stringify({ body }),
  })) as { message: OrderChatMessage };
  return payload.message;
}

export async function loadCompanies(storeId?: string): Promise<{ id: string; name: string }[]> {
  const params = new URLSearchParams();
  if (storeId) params.set('storeId', storeId);
  const suffix = params.toString() ? `?${params}` : '';
  const payload = (await request(`/catalog/companies${suffix}`)) as {
    items?: { id: string; name: string }[];
    companies?: string[];
  };
  if (payload.items?.length) return payload.items;
  return (payload.companies || []).map((name) => ({ id: name, name }));
}

/** Lookup medicine by barcode, QR payload, or SKU. */
export async function lookupProductByCode(code: string, storeId?: string) {
  const params = new URLSearchParams({ code: code.trim() });
  if (storeId) params.set('storeId', storeId);
  const payload = (await request(`/catalog/lookup?${params}`)) as { product: CatalogProduct };
  return toProduct(payload.product, 0);
}

export async function identifyMedicinePhoto(input: {
  scannedText?: string;
  hintName?: string;
  storeId?: string;
}) {
  return request('/prescriptions/identify', {
    method: 'POST',
    body: JSON.stringify(input),
  }) as Promise<{
    detected: import('../types').DetectedMedicine;
    matches: import('../types').CatalogPhotoMatch[];
    multiple: boolean;
    unclear: boolean;
  }>;
}

/** Same-formula alternatives for a known catalog product. */
export async function loadProductAlternatives(productId: string, storeId?: string, preferExact = false) {
  const params = new URLSearchParams();
  if (storeId) params.set('storeId', storeId);
  if (preferExact) params.set('exact', '1');
  const qs = params.toString();
  return request(
    `/catalog/products/${encodeURIComponent(productId)}/alternatives${qs ? `?${qs}` : ''}`,
  ) as Promise<import('../types').MedicineIdentifyResult>;
}

/** Identify medicine from typed / OCR text and return same-formula alternatives. */
export async function identifyMedicineScan(input: {
  productId?: string;
  query?: string;
  scannedText?: string;
  storeId?: string;
  preferExact?: boolean;
}) {
  return request('/catalog/scan/identify', {
    method: 'POST',
    body: JSON.stringify(input),
  }) as Promise<import('../types').MedicineIdentifyResult>;
}

/**
 * OCR a packaging / label photo, then return identified medicine + same-formula alternatives.
 * Uses a longer timeout because Tesseract OCR can be slow on first run.
 */
export async function analyzeMedicineScan(input: {
  imageUri: string;
  fileName?: string;
  mimeType?: string;
  storeId?: string;
}) {
  const form = new FormData();
  if (input.storeId) form.append('storeId', input.storeId);
  form.append('image', {
    uri: input.imageUri,
    name: input.fileName || 'scan.jpg',
    type: input.mimeType || 'image/jpeg',
  } as unknown as Blob);
  return request('/catalog/scan/analyze', { method: 'POST', body: form }, 60000) as Promise<
    import('../types').MedicineIdentifyResult
  >;
}

export async function matchMedicinePhoto(input: {
  storeId?: string;
  detected: import('../types').DetectedMedicine;
}) {
  return request('/prescriptions/match', {
    method: 'POST',
    body: JSON.stringify(input),
  }) as Promise<{
    detected: import('../types').DetectedMedicine;
    matches: import('../types').CatalogPhotoMatch[];
    multiple: boolean;
    unmatched: boolean;
    primary: import('../types').CatalogPhotoMatch | null;
    otherStores: {
      productId: string;
      storeId: string;
      storeName: string;
      address: string;
      openUntil: string;
      sku: string;
      name: string;
      price: number;
      stock: number;
      inStock: boolean;
      rxRequired: boolean;
    }[];
  }>;
}

export async function loadNearbyStores(input: {
  address: Partial<Address>;
  deliveryType?: 'standard' | 'express' | 'pickup';
  skus?: { sku: string; quantity: number }[];
}) {
  const lat = input.address.lat ?? input.address.latitude ?? null;
  const lng = input.address.lng ?? input.address.longitude ?? null;
  return request('/orders/nearby-stores', {
    method: 'POST',
    body: JSON.stringify({
      addressId: input.address.id,
      deliveryType: input.deliveryType,
      skus: input.skus,
      address: {
        label: input.address.label,
        recipientName: input.address.recipientName,
        phone: input.address.phone,
        houseNo: input.address.houseNo,
        street: input.address.street,
        area: input.address.area ?? input.address.subCity,
        city: input.address.city,
        landmark: input.address.landmark,
        deliveryInstructions: input.address.deliveryInstructions,
        line: input.address.line,
        lat,
        lng,
      },
    }),
  }) as Promise<{
    address: Partial<Address>;
    stores: import('../types').NearbyStoreOption[];
    message: string | null;
  }>;
}

export async function planCheckout(input: {
  deliveryType: 'standard' | 'express' | 'pickup';
  items: { productId: string; quantity: number }[];
  promoCode?: string;
  prescriptionNumber?: string;
  addressId?: string;
}) {
  return request('/orders/plan', {
    method: 'POST',
    body: JSON.stringify(input),
  }) as Promise<{
    split: boolean;
    stores: import('../types').CheckoutPlanStore[];
    combinedTotal: number;
    message: string | null;
  }>;
}

export async function placeCheckout(input: {
  deliveryType: 'standard' | 'express' | 'pickup';
  paymentLabel: string;
  paymentStatus?: 'paid' | 'unpaid';
  paymentTransactionId?: string;
  items: { productId: string; quantity: number }[];
  idempotencyKey: string;
  confirmSplit?: boolean;
  promoCode?: string;
  prescriptionNumber?: string;
  addressId?: string;
  address?: Partial<Address>;
  pickupContact?: { recipientName: string; phone: string };
  recipientName?: string;
  recipientPhone?: string;
  addressLine?: string;
}) {
  return request('/orders/checkout', {
    method: 'POST',
    body: JSON.stringify(input),
  }) as Promise<{
    checkoutGroupId: string;
    combinedTotal: number;
    reused: boolean;
    transactionId?: string | null;
    paymentStatus?: string;
    paymentLabel?: string;
    orders: {
      id: string;
      storeId: string;
      storeName: string;
      total: number;
      productSubtotal?: number;
      deliveryCharge?: number;
      serviceCharge?: number;
      bfpCharge?: number;
      discount?: number;
      paymentStatus?: string;
      paymentLabel?: string;
      transactionId?: string | null;
      itemCount: number;
      deliveryType: string;
      recipientName: string;
      recipientPhone: string;
      addressLine: string;
      riderName?: string | null;
      riderPhone?: string | null;
    }[];
  }>;
}


export type ScanMatchStatus =
  | 'exact'
  | 'possible'
  | 'unidentified'
  | 'pending_review'
  | 'failed';

export type ExtractedMedicineFields = {
  name: string;
  brand: string;
  genericName: string;
  strength: string;
  dosageForm: string;
  manufacturer: string;
  packSize: string;
};

export type MedicineSafetyBundle = {
  allergy: {
    status: 'known_match' | 'possible_match' | 'insufficient_ingredient_info' | 'no_known_match';
    message: string;
    matches: Array<Record<string, unknown>>;
    escalateToPharmacist: boolean;
    ingredientInfoComplete: boolean;
  };
  interactions: {
    status: 'found' | 'no_verified_record' | 'insufficient_ingredient_info' | 'unavailable';
    message: string;
    interactions: Array<{
      severity: string;
      summary: string;
      concern: string;
      nextStep: string;
      sourceName: string;
      sourceReference: string;
      verificationStatus: string;
      lastVerifiedAt: string | null;
      ingredients: string[];
    }>;
    escalateToPharmacist: boolean;
    providerAvailable: boolean;
  };
  monograph: {
    available: boolean;
    verificationStatus: string;
    message: string;
    monograph: Record<string, unknown> | null;
  };
  disclaimer: string;
};

export type ScanHistoryItem = {
  id: string;
  method: string;
  barcode: string | null;
  queryText: string;
  status: ScanMatchStatus | string;
  matchLabel: string;
  storeId: string | null;
  createdAt: string;
  product: {
    id: string;
    name: string;
    brand: string;
    genericName: string;
    strength: string;
    unitLabel: string;
    imageUrl: string;
    available: boolean;
  } | null;
  pendingMedicine: { id: string; status: string; nameHint: string; barcode: string | null } | null;
};

export type CustomerAllergyItem = {
  id: string;
  enteredName: string;
  genericName: string;
  reaction: string;
  matchStatus: string;
  medicineId: string | null;
  legacyImported?: boolean;
  createdAt: string;
};

export type CustomerMedicationItem = {
  id: string;
  enteredName: string;
  genericName: string;
  matchStatus: string;
  medicineId: string | null;
  productId: string | null;
  active: boolean;
  remainingQuantity: number;
  dailyUsage: number;
  quantityUnit: string;
  lowStockThreshold: number;
  lastTakenAt: string | null;
  daysRemaining: number;
  lowStock: boolean;
  createdAt: string;
};

export async function loadScanHistory(page = 1, limit = 20) {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) });
  return request(`/scan-history/mine?${params}`) as Promise<{
    page: number;
    limit: number;
    total: number;
    items: ScanHistoryItem[];
  }>;
}

export async function deleteScanHistoryItem(id: string) {
  await request(`/scan-history/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function deleteAllScanHistory() {
  return request('/scan-history/mine', { method: 'DELETE' }) as Promise<{ deleted: number }>;
}

/** Live barcode scan with match classification + history when authenticated. */

export async function scanBarcodeCode(code: string, storeId?: string): Promise<ScanIdentifyResult> {
  return request('/catalog/scan/barcode', {
    method: 'POST',
    body: JSON.stringify({ code, storeId }),
  }) as Promise<ScanIdentifyResult>;
}

export async function submitMedicineInfoReport(input: {
  category: string;
  description: string;
  productId?: string;
  medicineId?: string;
  pendingMedicineId?: string;
  scanHistoryId?: string;
}) {
  return request('/medicine-reports', {
    method: 'POST',
    body: JSON.stringify(input),
  }) as Promise<{ report: { id: string; status: string } }>;
}

export async function loadMyMedicineInfoReports() {
  return request('/medicine-reports/mine') as Promise<{
    items: Array<{ id: string; status: string; category: string; description: string; createdAt: string }>;
  }>;
}

export async function submitScannerAssistance(input: {
  question: string;
  context?: string;
  storeId?: string;
  productId?: string;
  medicineId?: string;
  pendingMedicineId?: string;
  scanHistoryId?: string;
}) {
  return request('/scanner-assistance', {
    method: 'POST',
    body: JSON.stringify(input),
  }) as Promise<{ request: { id: string; status: string }; threadId: string }>;
}

export async function loadMyScannerAssistance() {
  return request('/scanner-assistance/mine') as Promise<{
    items: Array<{ id: string; status: string; question: string; createdAt: string }>;
  }>;
}

/** Lookup medicine by barcode, QR payload, or SKU. */

export async function loadCustomerAllergies(familyMemberId?: string) {
  const suffix = familyMemberId ? `?familyMemberId=${encodeURIComponent(familyMemberId)}` : '';
  return request(`/safety/allergies${suffix}`) as Promise<{
    items: CustomerAllergyItem[];
    legacyFreeText: string;
  }>;
}

export async function createCustomerAllergy(input: {
  enteredName: string;
  genericName?: string;
  reaction?: string;
  medicineId?: string;
}) {
  return request('/safety/allergies', {
    method: 'POST',
    body: JSON.stringify(input),
  }) as Promise<{ item: CustomerAllergyItem }>;
}

export async function updateCustomerAllergy(
  id: string,
  input: {
    enteredName?: string;
    genericName?: string;
    reaction?: string;
    medicineId?: string | null;
  },
) {
  return request(`/safety/allergies/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  }) as Promise<{ item: CustomerAllergyItem }>;
}

export async function deleteCustomerAllergy(id: string) {
  await request(`/safety/allergies/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function loadCustomerMedications(familyMemberId?: string) {
  const suffix = familyMemberId ? `?familyMemberId=${encodeURIComponent(familyMemberId)}` : '';
  return request(`/safety/medications${suffix}`) as Promise<{ items: CustomerMedicationItem[] }>;
}

export async function createCustomerMedication(input: {
  enteredName: string;
  genericName?: string;
  medicineId?: string;
  productId?: string;
  remainingQuantity: number;
  dailyUsage: number;
  quantityUnit: string;
  lowStockThreshold: number;
  familyMemberId?: string;
}) {
  return request('/safety/medications', {
    method: 'POST',
    body: JSON.stringify(input),
  }) as Promise<{ item: CustomerMedicationItem }>;
}

export async function takeCustomerMedication(id: string, quantity?: number) {
  return request(`/safety/medications/${encodeURIComponent(id)}/take`, {
    method: 'POST',
    body: JSON.stringify(quantity === undefined ? {} : { quantity }),
  }) as Promise<{ item: CustomerMedicationItem }>;
}

export async function deleteCustomerMedication(id: string, familyMemberId?: string) {
  const suffix = familyMemberId ? `?familyMemberId=${encodeURIComponent(familyMemberId)}` : '';
  await request(`/safety/medications/${encodeURIComponent(id)}${suffix}`, { method: 'DELETE' });
}

export async function checkMedicineSafety(input: {
  name: string;
  genericName?: string;
  medicineId?: string;
  medicationIds?: string[];
  familyMemberId?: string;
}) {
  return request('/safety/check', {
    method: 'POST',
    body: JSON.stringify(input),
  }) as Promise<MedicineSafetyBundle>;
}

export async function loadMedicineMonograph(medicineId: string) {
  return request(`/safety/monograph/${encodeURIComponent(medicineId)}`) as Promise<{
    available: boolean;
    verificationStatus: string;
    message: string;
    monograph: Record<string, unknown> | null;
  }>;
}

export async function syncScanHistoryOffline(items: Array<Record<string, unknown>>) {
  return request('/scan-history/sync', {
    method: 'POST',
    body: JSON.stringify({ items }),
  }) as Promise<{ synced: number; results: Array<{ clientId: string; id: string; created: boolean }> }>;
}

export async function loadOfflineMedicineIndex(storeId?: string) {
  const params = new URLSearchParams({ limit: '2000' });
  if (storeId) params.set('storeId', storeId);
  return request(`/catalog/offline-index?${params}`) as Promise<{
    generatedAt: string;
    itemCount: number;
    disclaimer: string;
    offlineOcrAvailable: boolean;
    offlineOcrNote: string;
    items: Array<Record<string, unknown>>;
  }>;
}

export async function loadSystemCurrency() {
  return request('/system/currency') as Promise<{
    currency: {
      code: 'PKR' | 'USD';
      symbol: string;
      name: string;
      locale: string;
      fractionDigits: number;
      convertsAmounts: false;
      updatedAt: string | null;
    };
    note?: string;
  }>;
}



export type FamilyProfile = {
  id: string;
  ownerId: string;
  displayName: string;
  relationship: string;
  dateOfBirth: string | null;
  gender: string;
  isSelf: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  _count?: {
    allergies: number;
    medications: number;
    reminders: number;
    prescriptions: number;
    orders: number;
  };
};

export type FamilyCaregiverAccess = {
  id: string;
  ownerId: string;
  caregiverUserId: string;
  status: 'requested' | 'approved' | 'rejected' | 'revoked';
  viewHealth: boolean;
  manageMedications: boolean;
  manageReminders: boolean;
  viewPrescriptions: boolean;
  requestedAt: string;
  approvedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
  updatedAt: string;
  caregiver?: { id: string; name: string; email: string };
  owner?: { id: string; name: string; email: string };
};

export async function loadFamilyProfiles(): Promise<FamilyProfile[]> {
  const payload = await request('/family') as { items: FamilyProfile[] };
  return payload.items;
}

export async function createFamilyProfile(input: {
  displayName: string;
  relationship?: string;
  dateOfBirth?: string | null;
  gender?: string;
}): Promise<FamilyProfile> {
  const payload = await request('/family', {
    method: 'POST',
    body: JSON.stringify(input),
  }) as { item: FamilyProfile };
  return payload.item;
}

export async function updateFamilyProfile(id: string, input: {
  displayName?: string;
  relationship?: string;
  dateOfBirth?: string | null;
  gender?: string;
}): Promise<FamilyProfile> {
  const payload = await request(`/family/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  }) as { item: FamilyProfile };
  return payload.item;
}

export async function deactivateFamilyProfile(id: string): Promise<void> {
  await request(`/family/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export async function loadFamilyCaregivers(): Promise<FamilyCaregiverAccess[]> {
  const payload = await request('/family/caregivers') as { items: FamilyCaregiverAccess[] };
  return payload.items;
}

export async function loadCaregiverAccess(): Promise<FamilyCaregiverAccess[]> {
  const payload = await request('/family/caregiver-access') as { items: FamilyCaregiverAccess[] };
  return payload.items;
}

export async function loadCaregiverFamilyProfiles(ownerId: string): Promise<{
  items: FamilyProfile[];
  access: {
    viewHealth: boolean;
    manageMedications: boolean;
    manageReminders: boolean;
    viewPrescriptions: boolean;
  };
}> {
  return request(
    `/family/caregiver-access/${encodeURIComponent(ownerId)}/members`,
  ) as Promise<{
    items: FamilyProfile[];
    access: {
      viewHealth: boolean;
      manageMedications: boolean;
      manageReminders: boolean;
      viewPrescriptions: boolean;
    };
  }>;
}
export async function requestCaregiverAccess(ownerEmail: string): Promise<{
  item: FamilyCaregiverAccess;
  ownerName: string;
}> {
  return request('/family/caregivers/request', {
    method: 'POST',
    body: JSON.stringify({ ownerEmail }),
  }) as Promise<{ item: FamilyCaregiverAccess; ownerName: string }>;
}

export async function updateCaregiverAccess(id: string, input: {
  status: 'approved' | 'rejected' | 'revoked';
  viewHealth?: boolean;
  manageMedications?: boolean;
  manageReminders?: boolean;
  viewPrescriptions?: boolean;
}): Promise<FamilyCaregiverAccess> {
  const payload = await request(`/family/caregivers/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  }) as { item: FamilyCaregiverAccess };
  return payload.item;
}

export type SubscriptionFrequency = 'weekly' | 'monthly';
export type SubscriptionStatus = 'active' | 'paused' | 'cancelled';
export type RefillRequestStatus =
  | 'pending_approval'
  | 'approved'
  | 'rejected'
  | 'ordered'
  | 'cancelled';

export type SubscriptionItem = {
  id?: string;
  productId: string;
  quantity: number;
  name: string;
  price: number;
  storeId: string;
  storeName: string;
  rxRequired: boolean;
  stock?: number;
  imageUrl?: string;
};

export type MedicineSubscription = {
  id: string;
  name: string;
  frequency: SubscriptionFrequency;
  status: SubscriptionStatus;
  addressId: string | null;
  address: { id: string; label: string; line: string } | null;
  nextRefillAt: string;
  lastRefillAt: string | null;
  pausedAt: string | null;
  cancelledAt: string | null;
  createdAt: string;
  updatedAt: string;
  pendingRefill: { id: string; status: string; dueAt: string } | null;
  items: SubscriptionItem[];
};

export type SubscriptionRefill = {
  id: string;
  subscriptionId: string;
  subscriptionName: string;
  frequency: SubscriptionFrequency | null;
  status: RefillRequestStatus;
  dueAt: string;
  addressId: string | null;
  items: Array<{
    productId: string;
    quantity: number;
    name?: string;
    price?: number;
    storeId?: string;
    storeName?: string;
    rxRequired?: boolean;
    inStock?: boolean;
  }>;
  approvedAt: string | null;
  rejectedAt: string | null;
  orderedAt: string | null;
  orderNumber: string;
  checkoutGroupId: string;
  createdAt: string;
  requiresApproval: boolean;
  paymentRequired: boolean;
};

export async function loadSubscriptionMedicines(query?: string): Promise<Product[]> {
  const params = new URLSearchParams();
  if (query?.trim()) params.set('q', query.trim());
  const suffix = params.toString() ? `?${params}` : '';
  const payload = (await request(`/subscriptions/medicines${suffix}`)) as {
    medicines: Array<{
      id: string;
      name: string;
      brand?: string;
      price: number;
      storeId: string;
      storeName: string;
      rxRequired?: boolean;
      stock: number;
      imageUrl?: string;
      unitLabel?: string;
    }>;
  };
  return payload.medicines.map((row) => ({
    id: row.id,
    name: row.name,
    brand: row.brand || '',
    price: row.price,
    unitLabel: row.unitLabel || '',
    packSize: '',
    description: '',
    longDescription: '',
    category: '',
    inStock: row.stock > 0,
    cardTone: 'mint',
    bottleTone: '#5EC8C0',
    storeId: row.storeId,
    storeName: row.storeName,
    rxRequired: row.rxRequired,
    stock: row.stock,
  }));
}

export async function loadSubscriptions(): Promise<MedicineSubscription[]> {
  const payload = (await request('/subscriptions')) as { subscriptions: MedicineSubscription[] };
  return payload.subscriptions;
}

export async function loadSubscription(id: string): Promise<MedicineSubscription> {
  return request(`/subscriptions/${encodeURIComponent(id)}`) as Promise<MedicineSubscription>;
}

export async function createSubscription(input: {
  name?: string;
  frequency: SubscriptionFrequency;
  addressId: string;
  nextRefillAt?: string;
  items: { productId: string; quantity: number }[];
}): Promise<MedicineSubscription> {
  return request('/subscriptions', {
    method: 'POST',
    body: JSON.stringify(input),
  }) as Promise<MedicineSubscription>;
}

export async function updateSubscription(
  id: string,
  input: {
    name?: string;
    frequency?: SubscriptionFrequency;
    addressId?: string;
    nextRefillAt?: string;
    items?: { productId: string; quantity: number }[];
  },
): Promise<MedicineSubscription> {
  return request(`/subscriptions/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  }) as Promise<MedicineSubscription>;
}

export async function pauseSubscription(id: string): Promise<MedicineSubscription> {
  return request(`/subscriptions/${encodeURIComponent(id)}/pause`, { method: 'POST' }) as Promise<MedicineSubscription>;
}

export async function resumeSubscription(id: string): Promise<MedicineSubscription> {
  return request(`/subscriptions/${encodeURIComponent(id)}/resume`, { method: 'POST' }) as Promise<MedicineSubscription>;
}

export async function cancelSubscription(id: string): Promise<MedicineSubscription> {
  return request(`/subscriptions/${encodeURIComponent(id)}/cancel`, { method: 'POST' }) as Promise<MedicineSubscription>;
}

export async function loadSubscriptionRefills(id: string): Promise<SubscriptionRefill[]> {
  const payload = (await request(`/subscriptions/${encodeURIComponent(id)}/refills`)) as {
    refills: SubscriptionRefill[];
  };
  return payload.refills;
}

export async function loadPendingRefills(): Promise<SubscriptionRefill[]> {
  const payload = (await request('/subscriptions/refills/pending')) as { refills: SubscriptionRefill[] };
  return payload.refills;
}

export async function approveSubscriptionRefill(id: string): Promise<{
  refill: SubscriptionRefill;
  checkout: {
    refillId: string;
    addressId: string | null;
    items: { productId: string; quantity: number }[];
    autoPay: boolean;
  };
}> {
  return request(`/subscriptions/refills/${encodeURIComponent(id)}/approve`, {
    method: 'POST',
  }) as Promise<{
    refill: SubscriptionRefill;
    checkout: {
      refillId: string;
      addressId: string | null;
      items: { productId: string; quantity: number }[];
      autoPay: boolean;
    };
  }>;
}

export async function rejectSubscriptionRefill(id: string): Promise<SubscriptionRefill> {
  return request(`/subscriptions/refills/${encodeURIComponent(id)}/reject`, {
    method: 'POST',
  }) as Promise<SubscriptionRefill>;
}

export async function completeSubscriptionRefill(
  id: string,
  input?: { orderNumber?: string; checkoutGroupId?: string },
): Promise<SubscriptionRefill> {
  return request(`/subscriptions/refills/${encodeURIComponent(id)}/complete`, {
    method: 'POST',
    body: JSON.stringify(input ?? {}),
  }) as Promise<SubscriptionRefill>;
}

export async function updateCustomerMedication(id: string, input: Record<string, string | null>) {
  return request(`/safety/medications/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(input) });
}