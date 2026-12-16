import { Platform } from 'react-native';

/**
 * RELEASE BLOCKER â€” production HTTPS API origin.
 *
 * Set this to the real backend origin before a production/release build, e.g.:
 *   'https://api.your-domain.example'
 *
 * Leave empty until a real HTTPS URL is available. Release builds must not
 * fall back to LAN IPs or cleartext HTTP.
 *
 * Do not invent a domain here.
 */
export const PRODUCTION_API_BASE_URL = 'https://hera-api-production-fd853786.up.railway.app';

/**
 * Optional local Wi-Fi API origin for **development only** (e.g. `http://192.168.x.x:4000`).
 * Leave empty to rely on `adb reverse` / localhost. Never used in release builds.
 */
export const DEV_LAN_API_BASE_URL = '';

function trimBase(url: string) {
  return url.trim().replace(/\/+$/, '');
}

/** True when a release build is missing a configured HTTPS API base. */
export function isReleaseApiUnconfigured() {
  return !__DEV__ && !trimBase(PRODUCTION_API_BASE_URL);
}

/**
 * Ordered API base candidates for the current build.
 * - Development: localhost / 127.0.0.1, optional DEV_LAN override.
 * - Release: only PRODUCTION_API_BASE_URL (HTTPS required).
 */
export function resolveApiCandidates(): string[] {
  if (__DEV__) {
    const candidates: string[] = [];
    if (Platform.OS === 'android') {
      candidates.push('http://127.0.0.1:4000');
    } else {
      candidates.push('http://localhost:4000');
    }
    const lan = trimBase(DEV_LAN_API_BASE_URL);
    if (lan) candidates.push(lan);
    return candidates;
  }

  const prod = trimBase(PRODUCTION_API_BASE_URL);
  if (!prod) return [];
  if (!prod.startsWith('https://')) {
    throw new Error(
      'PRODUCTION_API_BASE_URL must use HTTPS (https://â€¦). Cleartext HTTP is not allowed in release builds.',
    );
  }
  return [prod];
}

export const RELEASE_API_CONFIG_HELP =
  'Set PRODUCTION_API_BASE_URL in src/lib/apiConfig.ts to your real HTTPS backend origin before shipping. Example: https://api.example.com';

