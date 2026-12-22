// https://docs.expo.dev/guides/customizing-metro/
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
config.resolver.sourceExts.push('sql');
// The web preview runs SQLite as WebAssembly.
config.resolver.assetExts.push('wasm');

module.exports = config;
