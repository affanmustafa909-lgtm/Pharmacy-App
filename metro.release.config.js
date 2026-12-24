const path = require('node:path');
const { getDefaultConfig, mergeConfig } = require('@react-native/metro-config');

const config = mergeConfig(getDefaultConfig(__dirname), {});
const apiConfigPath = path.join(__dirname, 'src', 'lib', 'apiConfig.ts');

// Release resolves the production-only module, so local origins never enter
// the JavaScript release bundle or fallback candidate list.
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === './apiConfig.variant' && context.originModulePath === apiConfigPath) {
    return context.resolveRequest(context, './apiConfig.release', platform);
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
