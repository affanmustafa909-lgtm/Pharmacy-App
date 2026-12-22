import AsyncStorage from '@react-native-async-storage/async-storage';
import { NativeEventEmitter, NativeModules, PermissionsAndroid, Platform } from 'react-native';

import { registerPushToken, removePushToken } from './api';
import { openNotificationTarget } from './notificationNavigation';

const TOKEN_KEY = 'hera.customer.fcmToken';

type HeraPushNative = {
  getToken: () => Promise<string | null>;
  getInitialNotification: () => Promise<Record<string, string> | null>;
  ensureChannel: () => Promise<boolean>;
};

const native = NativeModules.HeraPush as HeraPushNative | undefined;

let started = false;
let lastToken = '';
let inboxRefreshListener: (() => void) | null = null;

export function setPushInboxRefreshListener(listener: (() => void) | null) {
  inboxRefreshListener = listener;
}

async function requestAndroidPermission() {
  if (Platform.OS !== 'android' || Number(Platform.Version) < 33) return true;
  const result = await PermissionsAndroid.request(
    PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
    {
      title: 'Hera notifications',
      message: 'Allow Hera to send order, refill, and account updates.',
      buttonPositive: 'Allow',
      buttonNegative: 'Not now',
    },
  );
  return result === PermissionsAndroid.RESULTS.GRANTED;
}

function asData(payload: Record<string, string> | null | undefined) {
  if (!payload) return null;
  return payload;
}

export async function startCustomerPushSession() {
  if (started) {
    await refreshCustomerPushToken();
    return;
  }
  started = true;

  try {
    await native?.ensureChannel?.();
  } catch {
    // Channel creation is best-effort until a native rebuild includes HeraPush.
  }

  await requestAndroidPermission();
  await refreshCustomerPushToken();

  if (native) {
    const emitter = new NativeEventEmitter(NativeModules.HeraPush);
    emitter.addListener('HeraPushToken', (token: unknown) => {
      if (typeof token === 'string') void persistAndRegister(token);
    });
    emitter.addListener('HeraPushOpened', (payload: unknown) => {
      if (!payload || typeof payload !== 'object') return;
      const data = payload as Record<string, string>;
      openNotificationTarget({ type: data.type || 'order', data });
    });
    emitter.addListener('HeraPushReceived', () => {
      inboxRefreshListener?.();
    });
  }

  try {
    const initial = await native?.getInitialNotification?.();
    if (initial?.type || initial?.orderNumber || initial?.notificationId) {
      openNotificationTarget({ type: initial.type || 'order', data: initial });
    }
  } catch {
    // Ignore missing native module on the currently installed APK.
  }
}

async function persistAndRegister(token: string) {
  const trimmed = token.trim();
  if (trimmed.length < 20) return;
  lastToken = trimmed;
  await AsyncStorage.setItem(TOKEN_KEY, trimmed);
  await registerPushToken(trimmed, Platform.OS === 'ios' ? 'ios' : 'android');
}

export async function refreshCustomerPushToken() {
  if (!native?.getToken) return { registered: false, reason: 'native_fcm_unavailable' as const };
  try {
    const token = await native.getToken();
    if (!token) return { registered: false, reason: 'fcm_token_unavailable' as const };
    await persistAndRegister(token);
    return { registered: true as const };
  } catch {
    return { registered: false, reason: 'fcm_register_failed' as const };
  }
}

export async function stopCustomerPushSession() {
  started = false;
  const stored = lastToken || (await AsyncStorage.getItem(TOKEN_KEY)) || '';
  lastToken = '';
  try {
    if (stored) await removePushToken(stored);
    else await removePushToken();
  } catch {
    // Logout must continue even if token removal fails.
  }
  try {
    await AsyncStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore
  }
}
