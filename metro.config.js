const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");

// Use standard Expo Metro config
// Sentry's Metro config requires native modules not available in Expo Go
// When using a development build with native Sentry, switch to getSentryExpoConfig
const config = getDefaultConfig(__dirname);

// Ensure proper resolution of config files from project root
config.resolver = {
  ...config.resolver,
  nodeModulesPaths: [path.resolve(__dirname, "node_modules")],
};

module.exports = config;
