// The app shares the redaction engine and the fictional sample letters with
// the web app: src/core and src/samples live one level up, outside this
// project. Metro only bundles files inside its watch folders, so those two
// directories are added (not the whole repository).
const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
config.watchFolders = [
  ...(config.watchFolders ?? []),
  path.resolve(__dirname, '../src/core'),
  path.resolve(__dirname, '../src/samples'),
];

module.exports = config;
