// Metro resolves this variant to apiConfig.debug.ts for the embedded Debug
// bundle and apiConfig.release.ts for the Gradle Release bundle.
export {
  DEV_LAN_API_BASE_URL,
  PRODUCTION_API_BASE_URL,
  RELEASE_API_CONFIG_HELP,
  isReleaseApiUnconfigured,
  resolveApiCandidates,
} from './apiConfig.variant';
