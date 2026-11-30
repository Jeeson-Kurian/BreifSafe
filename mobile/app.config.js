// Expo app config. A JavaScript file (not app.json) so the Firebase config
// files stay optional: they are not committed, and CI or EAS provides them.
const fs = require('node:fs');
const path = require('node:path');

const ANDROID_PACKAGE = 'ai.frischgeist.briefsafe';
const IOS_BUNDLE_ID = 'ai.frischgeist.briefsafe';

const googleServicesAndroid = process.env.GOOGLE_SERVICES_JSON || './google-services.json';
const googleServicesIos = process.env.GOOGLE_SERVICE_INFO_PLIST || './GoogleService-Info.plist';
const exists = (file) => fs.existsSync(path.resolve(__dirname, file));

/** @type {import('expo/config').ExpoConfig} */
module.exports = {
  name: 'BriefSafe Counsellor',
  slug: 'briefsafe-counsellor',
  version: '0.1.0',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'light',
  backgroundColor: '#f6f8f7',
  android: {
    package: ANDROID_PACKAGE,
    // Session data lives only in memory; nothing should go into device backups either.
    allowBackup: false,
    adaptiveIcon: {
      foregroundImage: './assets/adaptive-icon.png',
      backgroundColor: '#0f3d3e',
    },
    ...(exists(googleServicesAndroid) ? { googleServicesFile: googleServicesAndroid } : {}),
  },
  ios: {
    bundleIdentifier: IOS_BUNDLE_ID,
    // react-native-executorch needs iOS 17.
    deploymentTarget: '17.0',
    supportsTablet: true,
    ...(exists(googleServicesIos) ? { googleServicesFile: googleServicesIos } : {}),
  },
  plugins: [
    '@react-native-firebase/app',
    '@react-native-firebase/app-check',
    [
      'expo-image-picker',
      {
        cameraPermission: 'BriefSafe uses the camera to read a letter. The photo stays on this phone.',
        photosPermission: 'BriefSafe opens a photo of a letter you choose. The photo stays on this phone.',
        microphonePermission: false,
      },
    ],
    [
      'expo-build-properties',
      {
        // react-native-executorch: Android 13 runtime, minSdkVersion 26.
        android: { minSdkVersion: 26 },
        // React Native Firebase v27 resolves the Firebase Apple SDK with SPM, which needs dynamic frameworks.
        ios: { useFrameworks: 'dynamic' },
      },
    ],
  ],
};
