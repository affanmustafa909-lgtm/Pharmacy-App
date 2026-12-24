const path = require('node:path');
const { getDefaultConfig, mergeConfig } = require('@react-native/metro-config');

const config = mergeConfig(getDefaultConfig(__dirname), {});
const apiConfigPath = path.join(__dirname, 'src', 'lib', 'apiConfig.ts');

// The checked-in embedded bundle is the Debug bundle. Keep its local-first
// behavior even when Metro is invoked with --dev false for a device APK.
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === './apiConfig.variant' && context.originModulePath === apiConfigPath) {
    return context.resolveRequest(context, './apiConfig.debug', platform);
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
