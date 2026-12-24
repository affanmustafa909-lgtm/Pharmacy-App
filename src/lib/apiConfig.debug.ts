import { Platform } from 'react-native';

/** Local API used by the Android Debug bundle. */
export const DEV_LAN_API_BASE_URL = 'http://192.168.100.11:4000';
export const PRODUCTION_API_BASE_URL = 'https://hera-api-production-fd853786.up.railway.app';
export const RELEASE_API_CONFIG_HELP =
  'The API is not configured. Check the local Debug backend or the production API configuration.';

function trimBase(url: string) {
  return url.trim().replace(/\/+$/, '');
}

export function isReleaseApiUnconfigured() {
  return false;
}

export function resolveApiCandidates(): string[] {
  const candidates = [trimBase(DEV_LAN_API_BASE_URL)];
  if (Platform.OS === 'android') {
    candidates.push('http://127.0.0.1:4000', 'http://10.0.2.2:4000');
  } else {
    candidates.push('http://localhost:4000');
  }
  const production = trimBase(PRODUCTION_API_BASE_URL);
  if (production) candidates.push(production);
  return candidates;
}
