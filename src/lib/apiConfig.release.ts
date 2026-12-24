import { Platform } from 'react-native';

/** Verified production API. Release bundles include this endpoint only. */
export const PRODUCTION_API_BASE_URL = 'https://hera-api-production-fd853786.up.railway.app';
export const DEV_LAN_API_BASE_URL = '';
export const RELEASE_API_CONFIG_HELP =
  'The production API is not configured. Contact the app administrator.';

export function isReleaseApiUnconfigured() {
  return !PRODUCTION_API_BASE_URL.trim();
}

export function resolveApiCandidates(): string[] {
  const production = PRODUCTION_API_BASE_URL.trim().replace(/\/+$/, '');
  if (!production) return [];
  if (!production.startsWith('https://')) {
    throw new Error('PRODUCTION_API_BASE_URL must use HTTPS in release builds.');
  }
  return [production];
}
