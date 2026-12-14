import type { Address } from '../types';

/**
 * Delivery-ready check aligned to the local Address schema
 * (street / subCity / city / phone / map pin), while still accepting
 * remote-shaped fields when present (houseNo / area / lat / lng / recipientName).
 */
export function isAddressComplete(address: Address | null | undefined): boolean {
  if (!address) return false;
  const phoneDigits = String(address.phone ?? '').replace(/\D/g, '');
  const street = address.street?.trim() || address.houseNo?.trim() || '';
  const area = address.subCity?.trim() || address.area?.trim() || '';
  const city = address.city?.trim() || '';
  const line = address.line?.trim() || '';
  const lat = address.latitude ?? address.lat ?? null;
  const lng = address.longitude ?? address.lng ?? null;
  const hasPlace = Boolean(street || area || city || line);
  return Boolean(
    phoneDigits.length >= 8 &&
      hasPlace &&
      city &&
      lat != null &&
      lng != null &&
      Number.isFinite(lat) &&
      Number.isFinite(lng),
  );
}

export function missingAddressFields(address: Address | null | undefined): string[] {
  if (!address) return ['address'];
  const missing: string[] = [];
  if (String(address.phone ?? '').replace(/\D/g, '').length < 8) missing.push('phone');
  const street = address.street?.trim() || address.houseNo?.trim() || '';
  if (!street && !address.line?.trim()) missing.push('street');
  const area = address.subCity?.trim() || address.area?.trim() || '';
  if (!area && !address.city?.trim() && !address.line?.trim()) missing.push('area');
  if (!address.city?.trim()) missing.push('city');
  const lat = address.latitude ?? address.lat ?? null;
  const lng = address.longitude ?? address.lng ?? null;
  if (lat == null || lng == null || !Number.isFinite(lat) || !Number.isFinite(lng)) {
    missing.push('map pin');
  }
  return missing;
}
