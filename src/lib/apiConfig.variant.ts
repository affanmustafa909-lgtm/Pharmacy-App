// TypeScript's non-Metro fallback is intentionally production-only. Metro's
// Debug config aliases this module to apiConfig.debug.ts.
export {
  PRODUCTION_API_BASE_URL,
  RELEASE_API_CONFIG_HELP,
  isReleaseApiUnconfigured,
  resolveApiCandidates,
} from './apiConfig.release';
export const DEV_LAN_API_BASE_URL = '';
