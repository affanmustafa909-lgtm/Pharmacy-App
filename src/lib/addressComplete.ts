import type { Address } from '../types';

const PAKISTAN_REGIONS = [
  'Punjab',
  'Sindh',
  'Khyber Pakhtunkhwa',
  'Balochistan',
  'Islamabad Capital Territory',
  'Gilgit-Baltistan',
  'Azad Jammu & Kashmir',
] as const;

function isPakistanCountry(country: string | null | undefined): boolean {
  return ['pk', 'pak', 'pakistan'].includes(
    String(country ?? '').trim().toLowerCase(),
  );
}

function isValidPakistanRegion(state: string | null | undefined): boolean {
  const normalized = String(state ?? '').trim().toLowerCase();
  return PAKISTAN_REGIONS.some(
    (region) => region.toLowerCase() === normalized,
  );
}

function isValidPakistanPhone(phone: string | null | undefined): boolean {
  let digits = String(phone ?? '').replace(/\D/g, '');

  if (digits.startsWith('0092')) {
    digits = digits.slice(4);
  } else if (digits.startsWith('92')) {
    digits = digits.slice(2);
  }

  if (/^3\d{9}$/.test(digits)) {
    digits = `0${digits}`;
  }

  return /^03\d{9}$/.test(digits);
}

function hasValidMapPin(address: Address): boolean {
  return (
    address.lat != null &&
    address.lng != null &&
    Number.isFinite(address.lat) &&
    Number.isFinite(address.lng)
  );
}

/** True only when a saved address has all required Pakistan delivery fields. */
export function isAddressComplete(address: Address | null | undefined): boolean {
  if (!address) return false;

  return Boolean(
    address.recipientName?.trim() &&
      isPakistanCountry(address.country) &&
      isValidPakistanRegion(address.state) &&
      isValidPakistanPhone(address.phone) &&
      address.houseNo?.trim() &&
      address.street?.trim() &&
      address.area?.trim() &&
      address.city?.trim() &&
      hasValidMapPin(address),
  );
}

export function missingAddressFields(address: Address | null | undefined): string[] {
  if (!address) return ['address'];

  const missing: string[] = [];

  if (!address.recipientName?.trim()) missing.push('recipient name');
  if (!isValidPakistanPhone(address.phone)) missing.push('Pakistani phone number');
  if (!address.houseNo?.trim()) missing.push('house / flat');
  if (!address.street?.trim()) missing.push('street');
  if (!address.area?.trim()) missing.push('area');
  if (!address.city?.trim()) missing.push('city');
  if (!isPakistanCountry(address.country)) missing.push('country (Pakistan)');
  if (!isValidPakistanRegion(address.state)) missing.push('Pakistani province / region');
  if (!hasValidMapPin(address)) missing.push('map pin');

  return missing;
}