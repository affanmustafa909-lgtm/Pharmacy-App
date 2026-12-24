import type { Address } from '../types';

const PK_METRO_NAMES: Record<string, string[]> = {
  karachi: ['karachi', 'khi'],
  islamabad: ['islamabad', 'isb', 'rawalpindi', 'pindi', 'f-10', 'f 10'],
  lahore: ['lahore', 'lhe'],
};

function normText(value: string | undefined | null): string {
  return String(value ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function inferMetroFromCoords(lat: number, lng: number): keyof typeof PK_METRO_NAMES | null {
  if (lat >= 24.55 && lat <= 25.35 && lng >= 66.85 && lng <= 67.55) return 'karachi';
  if (lat >= 33.35 && lat <= 33.85 && lng >= 72.75 && lng <= 73.35) return 'islamabad';
  if (lat >= 31.25 && lat <= 31.75 && lng >= 74.05 && lng <= 74.65) return 'lahore';
  return null;
}

function inferMetroFromText(city: string | undefined | null, line: string | undefined | null) {
  const hay = normText(`${city ?? ''} ${line ?? ''}`);
  for (const [id, names] of Object.entries(PK_METRO_NAMES)) {
    if (names.some((n) => hay.includes(n))) return id as keyof typeof PK_METRO_NAMES;
  }
  return null;
}

/** Client-side mirror of backend ADDRESS_GPS_MISMATCH checks (backend remains authoritative). */
export function validateCheckoutCityMatchesPin(address: Partial<Address> | null | undefined):
  | { ok: true }
  | { ok: false; message: string } {
  if (!address) return { ok: false, message: 'Add a delivery address.' };
  const lat = address.lat ?? address.latitude;
  const lng = address.lng ?? address.longitude;
  if (lat == null || lng == null) {
    return {
      ok: false,
      message: 'Confirm delivery location on the map. GPS is required and must match your city.',
    };
  }
  const gpsMetro = inferMetroFromCoords(lat, lng);
  const textMetro = inferMetroFromText(address.city, address.line);
  if (gpsMetro && textMetro && gpsMetro !== textMetro) {
    return {
      ok: false,
      message: `Map pin and city do not match (${gpsMetro} vs ${textMetro}). Move the pin or fix the city.`,
    };
  }
  return { ok: true };
}

/**
 * Normalize delivery address coords for checkout payload.
 * Accepts either lat/lng or latitude/longitude; never invents coordinates.
 */
export function normalizeCheckoutAddressCoords(
  address: Partial<Address> | null | undefined,
): Partial<Address> | undefined {
  if (!address) return undefined;

  const latRaw = address.lat ?? address.latitude;
  const lngRaw = address.lng ?? address.longitude;

  const lat =
    typeof latRaw === 'number' && Number.isFinite(latRaw) && latRaw >= -90 && latRaw <= 90
      ? latRaw
      : null;
  const lng =
    typeof lngRaw === 'number' && Number.isFinite(lngRaw) && lngRaw >= -180 && lngRaw <= 180
      ? lngRaw
      : null;

  const hasPair = lat != null && lng != null;

  return {
    ...address,
    // Backend checkout persists lat/lng into addressJson for tracking destination.
    lat: hasPair ? lat : null,
    lng: hasPair ? lng : null,
    latitude: hasPair ? lat : null,
    longitude: hasPair ? lng : null,
  };
}
