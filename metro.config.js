const { getDefaultConfig } = require("expo/metro-config");
// const { withNativeWind } = require('nativewind/metro');
const path = require('path');

const config = getDefaultConfig(__dirname);

// Ensure proper resolution of config files from project root
config.resolver = {
  ...config.resolver,
  nodeModulesPaths: [
    path.resolve(__dirname, 'node_modules'),
  ],
  // extraNodeModules: {
  //   'tailwind.config': path.resolve(__dirname, 'tailwind.config.js'),
  // },
};

// module.exports = withNativeWind(config, { input: './global.css' });
module.exports = config;