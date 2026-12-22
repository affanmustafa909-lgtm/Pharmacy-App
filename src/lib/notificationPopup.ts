import type { AppNotification } from '@/types';
import { getLanguage, t } from '@/i18n';

export type PopupNotification = AppNotification;

export function notificationIcon(type: string): string {
  if (type === 'delivery_otp' || type === 'message') return 'bicycle-outline';
  if (type === 'order') return 'cube-outline';
  if (type === 'payment' || type === 'refund') return 'card-outline';
  if (type.startsWith('prescription')) return 'document-text-outline';
  if (type === 'pharmacist_message') return 'chatbubble-ellipses-outline';
  if (type === 'low_stock' || type === 'stock' || type === 'cabinet') return 'medkit-outline';
  if (type === 'reminder' || type === 'reorder' || type === 'refill') return 'alarm-outline';
  if (type === 'scan_safety') return 'shield-outline';
  if (type.startsWith('scanner_')) return 'scan-outline';
  if (type.startsWith('caregiver') || type.startsWith('family')) return 'people-outline';
  if (type.startsWith('subscription')) return 'repeat-outline';
  if (type === 'store') return 'business-outline';
  if (type === 'security' || type === 'account') return 'lock-closed-outline';
  return 'notifications-outline';
}

function categoryKey(type: string) {
  if (type === 'delivery_otp' || type === 'message') return 'delivery';
  if (type === 'order') return 'order';
  if (type === 'payment' || type === 'refund') return 'payment';
  if (type === 'pharmacist_message') return 'pharmacist';
  if (type.startsWith('prescription')) return 'prescription';
  if (type === 'low_stock' || type === 'stock' || type === 'cabinet') return 'cabinet';
  if (type === 'reminder' || type === 'reorder' || type === 'refill') return 'reminder';
  if (type === 'scan_safety') return 'safety';
  if (type.startsWith('scanner_')) return 'scanner';
  if (type.startsWith('caregiver') || type.startsWith('family')) return 'family';
  if (type.startsWith('subscription')) return 'subscription';
  if (type === 'store') return 'store';
  if (type === 'security' || type === 'account') return 'account';
  return 'notice';
}

export function popupCopy(item: PopupNotification) {
  const key = categoryKey(item.type);
  if (getLanguage() === 'ur') {
    return {
      title: t(`popup.${key}`),
      body: t(`popup.${key}Body`),
    };
  }
  return {
    title: item.title?.trim() || t(`popup.${key}`),
    body: item.body?.trim() || t(`popup.${key}Body`),
  };
}

const inboxListeners = new Set<() => void>();

export function subscribeInboxSync(listener: () => void) {
  inboxListeners.add(listener);
  return () => {
    inboxListeners.delete(listener);
  };
}

export function emitInboxSync() {
  inboxListeners.forEach((listener) => listener());
}

export function collectNewNotifications(
  items: AppNotification[],
  seenIds: Set<string>,
  primed: boolean,
) {
  if (!primed) {
    for (const item of items) seenIds.add(item.id);
    return [] as AppNotification[];
  }
  const fresh = items
    .filter((item) => item.id && !seenIds.has(item.id))
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  for (const item of fresh) seenIds.add(item.id);
  return fresh;
}
