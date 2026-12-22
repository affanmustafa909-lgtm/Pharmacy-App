import { router } from '@/navigation/router';
import type { AppNotification } from '@/types';

export function openNotificationTarget(item: {
  type: string;
  data?: Record<string, unknown> | AppNotification['data'];
}) {
  const data = (item.data || {}) as Record<string, unknown>;
  const orderNumber = typeof data.orderNumber === 'string' ? data.orderNumber : '';
  const type = item.type || '';

  if (type === 'delivery_otp' || data.kind === 'delivery_otp') {
    if (orderNumber) {
      router.push(`/track-order?orderNumber=${encodeURIComponent(orderNumber)}`);
      return;
    }
    router.push('/orders');
    return;
  }

  if (type === 'subscription_refill' || type.startsWith('subscription_refill')) {
    const subscriptionId = typeof data.subscriptionId === 'string' ? data.subscriptionId : '';
    if (subscriptionId) {
      router.push(`/subscriptions/${encodeURIComponent(subscriptionId)}`);
      return;
    }
    router.push('/subscriptions');
    return;
  }

  if (type === 'reorder') {
    if (orderNumber) {
      router.push(`/reorder/${encodeURIComponent(orderNumber)}`);
    } else if (typeof data.productId === 'string' && data.productId) {
      router.push(`/product/${data.productId}`);
    } else {
      router.push('/reminders');
    }
    return;
  }

  if (type === 'reminder' || type === 'refill') {
    router.push('/reminders');
    return;
  }

  if (type.startsWith('caregiver') || type.startsWith('family')) {
    router.push('/family');
    return;
  }

  if (type === 'low_stock' || type === 'cabinet') {
    router.push('/medicine-cabinet');
    return;
  }

  if (type === 'scan_safety') {
    router.push('/medicine-safety');
    return;
  }

  if (type.startsWith('scanner_') || type === 'stock') {
    if (typeof data.productId === 'string' && data.productId) {
      router.push(`/product/${data.productId}`);
      return;
    }
    router.push('/scan');
    return;
  }

  if (type === 'pharmacist_message' || data.kind === 'pharmacist_message') {
    const storeId = typeof data.storeId === 'string' ? data.storeId : '';
    router.push(storeId ? `/pharmacist-chat?storeId=${encodeURIComponent(storeId)}` : '/pharmacist-chat');
    return;
  }

  if (type === 'message' || data.kind === 'order_message') {
    if (orderNumber) {
      router.push(`/order-chat?orderNumber=${encodeURIComponent(orderNumber)}`);
      return;
    }
  }

  if (type === 'security' || type === 'account') {
    router.push('/account-settings');
    return;
  }

  if (type === 'store') {
    const storeId = typeof data.storeId === 'string' ? data.storeId : '';
    router.push(storeId ? `/store/${encodeURIComponent(storeId)}` : '/pharmacies');
    return;
  }

  if (orderNumber) {
    router.push(`/track-order?orderNumber=${encodeURIComponent(orderNumber)}`);
    return;
  }
  if (typeof data.prescriptionNumber === 'string' || type.startsWith('prescription')) {
    router.push('/prescriptions');
    return;
  }
  if (typeof data.productId === 'string') {
    router.push(`/product/${data.productId}`);
    return;
  }
  router.push('/notifications');
}
