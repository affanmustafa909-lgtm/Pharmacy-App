/** Pure helpers for Customer App demo/fallback cleanup (Phase 8). */

export function isPlaceholderAddressId(id: string | null | undefined): boolean {
  if (!id) return true;
  return id === 'a1' || id === 'a2' || id.startsWith('fallback-');
}

export function addressesAfterFailedLoad(): [] {
  return [];
}

export function filterRealAddresses<T extends { id: string }>(items: T[]): T[] {
  return items.filter((item) => !isPlaceholderAddressId(item.id));
}

export function hasPharmacyMapCoords(store: {
  latitude?: number | null;
  longitude?: number | null;
}): boolean {
  return (
    store.latitude != null &&
    store.longitude != null &&
    Number.isFinite(store.latitude) &&
    Number.isFinite(store.longitude)
  );
}

export function isCodPaymentLabel(label: string): boolean {
  const normalized = label.trim().toLowerCase();
  return normalized === 'cash on delivery' || normalized === 'cod' || normalized === 'cash';
}

export function isSimulatedCardPayment(method: {
  type?: string;
  label?: string;
}): boolean {
  const type = String(method.type || '').toLowerCase();
  if (type === 'debit_card' || type === 'credit_card') return true;
  const label = String(method.label || '').toLowerCase();
  return label.includes('debit card') || label.includes('credit card');
}

export function cardMethodFromPayment(method: {
  type?: string;
  label?: string;
}): 'debit_card' | 'credit_card' {
  const type = String(method.type || '').toLowerCase();
  if (type === 'credit_card') return 'credit_card';
  if (type === 'debit_card') return 'debit_card';
  return /credit/i.test(String(method.label || '')) ? 'credit_card' : 'debit_card';
}

export function paymentMethodCaption(
  label: string,
  options?: { paid?: boolean; transactionId?: string | null },
): string {
  if (isCodPaymentLabel(label)) {
    return 'Pay the rider in cash when your order arrives';
  }
  if (/debit card|credit card/i.test(label)) {
    if (options?.paid) {
      return options.transactionId
        ? `${label} · TEST MODE paid · ${options.transactionId}`
        : `${label} · TEST MODE payment recorded (no real charge)`;
    }
    return `${label} · TEST MODE — enter a published test card. No real charge.`;
  }
  return `Payment: ${label}`;
}

export function orderSuccessSubtitle(order: {
  id: string;
  total: number;
  paymentLabel: string;
  paymentStatus?: string;
  transactionId?: string | null;
} | null): string | null {
  if (!order) return null;
  const paid =
    order.paymentStatus === 'paid' ||
    Boolean(order.transactionId) ||
    !isCodPaymentLabel(order.paymentLabel);
  return `Order #${order.id} · $${Number(order.total).toFixed(2)} · ${paymentMethodCaption(order.paymentLabel, {
    paid,
    transactionId: order.transactionId,
  })}`;
}

export function showNotificationDot(unreadCount: number): boolean {
  return unreadCount > 0;
}

export function formatLocationAge(ageMs: number | null | undefined): string | null {
  if (ageMs == null || !Number.isFinite(ageMs) || ageMs < 0) return null;
  const seconds = Math.round(ageMs / 1000);
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  return `${hours}h ago`;
}
