module.exports = function (api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
    // react-native-executorch runs inference on worklet threads. Must stay last.
    plugins: ['react-native-worklets/plugin'],
  };
};
