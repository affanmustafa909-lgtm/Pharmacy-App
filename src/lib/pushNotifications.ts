import { PermissionsAndroid, Platform } from 'react-native';
import notifee, {
  AndroidImportance,
  AndroidVisibility,
  AuthorizationStatus,
  EventType,
} from '@notifee/react-native';
import { getApps } from '@react-native-firebase/app';
import {
  deleteToken,
  getInitialNotification,
  getMessaging,
  getToken,
  onMessage,
  onNotificationOpenedApp,
  onTokenRefresh,
  registerDeviceForRemoteMessages,
  requestPermission as requestMessagingPermission,
  setBackgroundMessageHandler,
  type RemoteMessage,
} from '@react-native-firebase/messaging';

import { router } from '@/navigation/router';
import {
  clearCustomerPushToken,
  loadNotifications,
  registerCustomerPushToken,
} from './api';

export const CUSTOMER_ORDER_CHANNEL_ID = 'hera_customer_orders_v1';

const presentedIds = new Set<string>();
let bootstrapped = false;
let permissionDenied = false;
let fcmUnavailableReason = '';
let unsubscribeTokenRefresh: (() => void) | null = null;
let unsubscribeForegroundMessage: (() => void) | null = null;
let unsubscribeOpenedApp: (() => void) | null = null;
let lastRegisteredToken = '';
let backgroundHandlersRegistered = false;
let notifeeHandlersWired = false;

function orderNumberFromData(data?: Record<string, unknown> | null): string {
  if (!data) return '';
  const direct = data.orderNumber;
  if (typeof direct === 'string' && direct.trim()) return direct.trim();
  const nested = data.number;
  if (typeof nested === 'string' && nested.trim()) return nested.trim();
  return '';
}

function remoteDataAsRecord(
  data?: Record<string, unknown> | null,
): Record<string, unknown> | undefined {
  if (!data) return undefined;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(data)) {
    if (value == null) continue;
    out[key] = value;
  }
  return out;
}

/** Opens the existing Activity Center destinations — never a second notification UI. */
function openFromPushData(data?: Record<string, unknown> | null) {
  if (!data) return;
  const orderNumber = orderNumberFromData(data);
  const type = typeof data.type === 'string' ? data.type : '';
  const kind = typeof data.kind === 'string' ? data.kind : '';

  if (type === 'delivery_otp' || kind === 'delivery_otp') {
    if (orderNumber) {
      router.push(`/track-order?orderNumber=${encodeURIComponent(orderNumber)}`);
      return;
    }
    router.push('/orders');
    return;
  }
  if (type === 'reorder') {
    if (orderNumber) {
      router.push(`/reorder/${encodeURIComponent(orderNumber)}`);
      return;
    }
    router.push('/reminders');
    return;
  }
  if (orderNumber) {
    router.push(`/track-order?orderNumber=${encodeURIComponent(orderNumber)}`);
    return;
  }
  if (typeof data.prescriptionNumber === 'string') {
    router.push('/prescriptions');
    return;
  }
  if (typeof data.productId === 'string' && data.productId) {
    router.push(`/product/${data.productId}`);
    return;
  }
  if (type.startsWith('scanner_')) {
    router.push('/scan-history');
    return;
  }
  router.push('/notifications');
}

function isFirebaseReady() {
  try {
    return getApps().length > 0;
  } catch {
    return false;
  }
}

function messagingInstance() {
  if (!isFirebaseReady()) {
    throw new Error(
      'Firebase not configured (add android/app/google-services.json for FCM)',
    );
  }
  return getMessaging();
}

export function getPushSetupStatus() {
  return {
    permissionDenied,
    fcmUnavailableReason,
    channelId: CUSTOMER_ORDER_CHANNEL_ID,
    tokenRegistered: Boolean(lastRegisteredToken) && !fcmUnavailableReason,
    messagingReady: isFirebaseReady(),
  };
}

export async function ensureCustomerNotificationChannel() {
  await notifee.createChannel({
    id: CUSTOMER_ORDER_CHANNEL_ID,
    name: 'Hera Pharmacy Updates',
    description: 'Order, delivery, and pharmacy notifications',
    importance: AndroidImportance.HIGH,
    visibility: AndroidVisibility.PUBLIC,
    vibration: true,
    lights: true,
  });
}

export async function requestNotificationPermission(): Promise<boolean> {
  if (Platform.OS === 'android' && Platform.Version >= 33) {
    const result = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
    );
    if (result !== PermissionsAndroid.RESULTS.GRANTED) {
      permissionDenied = true;
      return false;
    }
  }

  try {
    await requestMessagingPermission(messagingInstance());
  } catch {
    /* Android may no-op; Notifee path below remains authoritative */
  }

  const settings = await notifee.requestPermission();
  const ok =
    settings.authorizationStatus === AuthorizationStatus.AUTHORIZED ||
    settings.authorizationStatus === AuthorizationStatus.PROVISIONAL;
  permissionDenied = !ok;
  return ok;
}

export async function displayCustomerNotification(input: {
  id: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
}) {
  if (presentedIds.has(input.id)) return;
  presentedIds.add(input.id);
  if (presentedIds.size > 200) {
    const first = presentedIds.values().next().value as string | undefined;
    if (first) presentedIds.delete(first);
  }

  await ensureCustomerNotificationChannel();
  await notifee.displayNotification({
    id: input.id,
    title: input.title,
    body: input.body,
    data: Object.fromEntries(
      Object.entries(input.data || {}).map(([key, value]) => [
        key,
        typeof value === 'string' ? value : JSON.stringify(value),
      ]),
    ),
    android: {
      channelId: CUSTOMER_ORDER_CHANNEL_ID,
      pressAction: { id: 'default' },
      importance: AndroidImportance.HIGH,
      visibility: AndroidVisibility.PUBLIC,
      smallIcon: 'ic_launcher',
    },
  });
}

async function displayFromRemoteMessage(remoteMessage: RemoteMessage) {
  const id =
    remoteMessage.messageId ||
    remoteMessage.data?.notificationId ||
    `fcm-${Date.now()}`;
  const title =
    remoteMessage.notification?.title ||
    remoteMessage.data?.title ||
    'Hera Pharmacy';
  const body =
    remoteMessage.notification?.body ||
    remoteMessage.data?.body ||
    'You have a new update';
  await displayCustomerNotification({
    id: String(id),
    title: String(title),
    body: String(body),
    data: remoteDataAsRecord(remoteMessage.data),
  });
}

async function persistToken(token: string) {
  if (!token) throw new Error('FCM returned an empty token');
  if (token === lastRegisteredToken) return;
  await registerCustomerPushToken(token, Platform.OS === 'ios' ? 'ios' : 'android');
  lastRegisteredToken = token;
  fcmUnavailableReason = '';
}

/**
 * Register FCM token with backend and wire foreground / open handlers.
 * Background handler must already be registered from index.js.
 */
export async function registerPushTokenWithBackend(): Promise<{
  registered: boolean;
  reason?: string;
}> {
  try {
    if (!isFirebaseReady()) {
      fcmUnavailableReason =
        'Firebase not configured (add android/app/google-services.json for FCM)';
      return { registered: false, reason: fcmUnavailableReason };
    }

    const allowed = await requestNotificationPermission();
    if (!allowed) {
      fcmUnavailableReason = 'Notification permission denied';
      return { registered: false, reason: fcmUnavailableReason };
    }

    const messaging = messagingInstance();

    if (Platform.OS === 'ios') {
      await registerDeviceForRemoteMessages(messaging);
    }

    const token = await getToken(messaging);
    await persistToken(token);

    unsubscribeTokenRefresh?.();
    unsubscribeTokenRefresh = onTokenRefresh(messaging, (next: string) => {
      void persistToken(next).catch(() => undefined);
    });

    unsubscribeForegroundMessage?.();
    unsubscribeForegroundMessage = onMessage(messaging, async (remoteMessage: RemoteMessage) => {
      await displayFromRemoteMessage(remoteMessage);
    });

    unsubscribeOpenedApp?.();
    unsubscribeOpenedApp = onNotificationOpenedApp(messaging, (remoteMessage: RemoteMessage) => {
      openFromPushData(remoteDataAsRecord(remoteMessage.data));
    });

    const initial = await getInitialNotification(messaging).catch(() => null);
    if (initial?.data) {
      setTimeout(() => openFromPushData(remoteDataAsRecord(initial.data)), 450);
    }

    return { registered: true };
  } catch (error) {
    const reason =
      error instanceof Error
        ? `FCM token registration failed: ${error.message}`
        : 'FCM token registration failed';
    fcmUnavailableReason = reason;
    return { registered: false, reason };
  }
}

export async function unregisterPushTokenOnLogout() {
  unsubscribeTokenRefresh?.();
  unsubscribeTokenRefresh = null;
  unsubscribeForegroundMessage?.();
  unsubscribeForegroundMessage = null;
  unsubscribeOpenedApp?.();
  unsubscribeOpenedApp = null;

  try {
    if (!isFirebaseReady()) {
      await clearCustomerPushToken(lastRegisteredToken || undefined);
      return;
    }
    const messaging = messagingInstance();
    const token = lastRegisteredToken || (await getToken(messaging).catch(() => ''));
    await clearCustomerPushToken(token || undefined);
    if (token) await deleteToken(messaging).catch(() => undefined);
  } catch {
    await clearCustomerPushToken(undefined).catch(() => undefined);
  } finally {
    lastRegisteredToken = '';
  }
}

/** Optional: surface a few unread inbox rows as system banners (deduped by id). */
export async function syncInboxToSystemNotifications() {
  const payload = await loadNotifications();
  const unread = (payload.notifications || []).filter((item) => !item.read);
  for (const item of unread.slice(0, 8)) {
    const data =
      item.data && typeof item.data === 'object'
        ? {
            ...(item.data as Record<string, unknown>),
            type: (item.data as Record<string, unknown>).type ?? item.type,
          }
        : { type: item.type };
    await displayCustomerNotification({
      id: item.id,
      title: item.title,
      body: item.body,
      data,
    });
  }
  return payload;
}

function wireNotifeePressHandlers() {
  if (notifeeHandlersWired) return;
  notifeeHandlersWired = true;

  notifee.onForegroundEvent(({ type, detail }) => {
    if (type !== EventType.PRESS) return;
    openFromPushData(detail.notification?.data as Record<string, unknown> | undefined);
  });

  notifee
    .getInitialNotification()
    .then((initial) => {
      openFromPushData(initial?.notification?.data as Record<string, unknown> | undefined);
    })
    .catch(() => undefined);
}

/** Called from index.js so background taps work even before React mounts. */
export function registerNotifeeBackgroundHandler() {
  notifee.onBackgroundEvent(async ({ type, detail }) => {
    if (type !== EventType.PRESS) return;
    const data = detail.notification?.data as Record<string, unknown> | undefined;
    setTimeout(() => openFromPushData(data), 600);
  });
}

/**
 * Must run in index.js before AppRegistry.
 * Handles data-only FCM while backgrounded.
 */
export function registerFcmBackgroundHandler() {
  if (backgroundHandlersRegistered) return;
  if (!isFirebaseReady()) {
    fcmUnavailableReason =
      'Firebase not configured (add android/app/google-services.json for FCM)';
    return;
  }

  backgroundHandlersRegistered = true;
  setBackgroundMessageHandler(messagingInstance(), async (remoteMessage: RemoteMessage) => {
    await ensureCustomerNotificationChannel();
    if (!remoteMessage.notification) {
      await displayFromRemoteMessage(remoteMessage);
    }
  });
}

export async function bootstrapCustomerPush() {
  if (bootstrapped) return getPushSetupStatus();
  bootstrapped = true;
  await ensureCustomerNotificationChannel();
  await registerPushTokenWithBackend();
  wireNotifeePressHandlers();
  return getPushSetupStatus();
}

/** Allow re-bootstrap after logout → login in the same JS session. */
export function resetCustomerPushBootstrapFlag() {
  bootstrapped = false;
}
