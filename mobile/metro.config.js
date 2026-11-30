// The app shares the redaction engine with the web app: src/core lives one
// level up, outside this project. Metro only bundles files inside its watch
// folders, so that one directory is added (not the whole repository).
const path = require('node:path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
config.watchFolders = [...(config.watchFolders ?? []), path.resolve(__dirname, '../src/core')];

module.exports = config;
